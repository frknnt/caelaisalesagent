-- Parity: per-site security filters (IP, country, spam, off-topic).
-- The server applies them with deterministic rules; no model decides.
-- Only counts are kept: no address, country, key or message text.

create function private.is_country_code_list(p_codes text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(code ~ '^[A-Z]{2}$'), true)
  from unnest(p_codes) as code;
$$;

create function private.is_blocked_topic_list(p_topics text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(
    char_length(btrim(topic)) between 2 and 60 and topic = btrim(topic)
  ), true)
  from unnest(p_topics) as topic;
$$;

-- Check constraints run as the writing role, so writers need these pure helpers.
revoke all on function private.is_country_code_list(text[]) from public, anon;
revoke all on function private.is_blocked_topic_list(text[]) from public, anon;
grant execute on function private.is_country_code_list(text[]) to authenticated, service_role;
grant execute on function private.is_blocked_topic_list(text[]) to authenticated, service_role;

create table public.site_security_filters (
  site_id uuid primary key,
  organization_id uuid not null,
  blocked_ips inet[] not null default '{}',
  blocked_countries text[] not null default '{}',
  spam_filter_enabled boolean not null default false,
  spam_max_links smallint not null default 2,
  spam_max_chars smallint not null default 600,
  blocked_topics text[] not null default '{}',
  updated_at timestamptz not null default now(),
  foreign key (organization_id, site_id)
    references public.sites (organization_id, id) on delete cascade,
  constraint site_security_filters_ips_check check (
    cardinality(blocked_ips) <= 200 and array_position(blocked_ips, null) is null
  ),
  constraint site_security_filters_countries_check check (
    cardinality(blocked_countries) <= 250
    and array_position(blocked_countries, null) is null
    and private.is_country_code_list(blocked_countries)
  ),
  constraint site_security_filters_topics_check check (
    cardinality(blocked_topics) <= 50
    and array_position(blocked_topics, null) is null
    and private.is_blocked_topic_list(blocked_topics)
  ),
  constraint site_security_filters_links_check check (spam_max_links between 0 and 20),
  constraint site_security_filters_chars_check check (spam_max_chars between 50 and 1000)
);

create index site_security_filters_organization_idx
  on public.site_security_filters (organization_id);

alter table public.site_security_filters enable row level security;

create policy site_security_filters_select_member
on public.site_security_filters for select
to authenticated
using ((select private.is_organization_member(organization_id)));

create policy site_security_filters_insert_editor
on public.site_security_filters for insert
to authenticated
with check ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor'])));

create policy site_security_filters_update_editor
on public.site_security_filters for update
to authenticated
using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor'])))
with check ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor'])));

revoke all on table public.site_security_filters from public, anon, authenticated, service_role;
grant select, insert, update on table public.site_security_filters to authenticated;
-- The widget server reads the filters; panel writes go through RLS.
grant select on table public.site_security_filters to service_role;

-- New refusal reasons on the F07 counter.
alter table public.widget_denial_counts
  drop constraint widget_denial_counts_reason_check;
alter table public.widget_denial_counts
  add constraint widget_denial_counts_reason_check check (
    reason in (
      'revoked_key', 'expired_key', 'domain_not_allowed', 'site_inactive',
      'ip_blocked', 'country_blocked', 'spam', 'off_topic'
    )
  ) not valid;
alter table public.widget_denial_counts
  validate constraint widget_denial_counts_reason_check;

-- One filter hit, counted per site, reason and hour.
create function public.record_widget_filter_hit(p_site_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  site_organization uuid;
  this_hour timestamptz := date_trunc('hour', now());
begin
  if p_reason is null
    or p_reason not in ('ip_blocked', 'country_blocked', 'spam', 'off_topic') then
    raise exception 'filter_reason_invalid' using errcode = '22023';
  end if;
  select site.organization_id into site_organization
  from public.sites as site where site.id = p_site_id;
  if site_organization is null then
    return;
  end if;

  insert into public.widget_denial_counts as counts (organization_id, site_id, reason, bucket)
  values (site_organization, p_site_id, p_reason, this_hour)
  on conflict (site_id, reason, bucket)
  do update set denials = least(counts.denials, 2147483646) + 1, last_denied_at = now();

  delete from public.widget_denial_counts as counts
  where counts.site_id = p_site_id and counts.bucket < this_hour - interval '7 days';
end;
$$;

revoke all on function public.record_widget_filter_hit(uuid, text) from public, anon, authenticated;
grant execute on function public.record_widget_filter_hit(uuid, text) to service_role;
