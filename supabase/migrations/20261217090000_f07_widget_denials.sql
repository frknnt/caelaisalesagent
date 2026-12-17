-- F07: a refused widget bootstrap is no longer silent for the site owner.
-- Refusals of a known key are counted per site, reason and hour. No host name,
-- key, address or visitor data is stored. The caller still sees one generic
-- `denied`, so nothing about the reason leaks to the embedding page.

create table public.widget_denial_counts (
  organization_id uuid not null,
  site_id uuid not null,
  reason text not null,
  bucket timestamptz not null,
  denials integer not null default 1,
  last_denied_at timestamptz not null default now(),
  primary key (site_id, reason, bucket),
  foreign key (organization_id, site_id)
    references public.sites (organization_id, id) on delete cascade,
  constraint widget_denial_counts_reason_check check (
    reason in ('revoked_key', 'expired_key', 'domain_not_allowed', 'site_inactive')
  ),
  constraint widget_denial_counts_positive check (denials > 0)
);

create index widget_denial_counts_organization_idx
  on public.widget_denial_counts (organization_id, bucket desc);

alter table public.widget_denial_counts enable row level security;

create policy widget_denial_counts_select_member
on public.widget_denial_counts for select
to authenticated
using ((select private.has_active_session()) and organization_id in (
  select membership.organization_id
  from public.memberships as membership
  where membership.user_id = (select auth.uid())
));

revoke all on table public.widget_denial_counts from public, anon, authenticated, service_role;
grant select on table public.widget_denial_counts to authenticated;
-- Server side reads and support resets. Rows are written only by the function.
grant select, delete on table public.widget_denial_counts to service_role;

-- Why a known key was refused. Unknown keys are not attributed to any site.
create function private.record_widget_denial(p_public_key text, p_hostname text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  found record;
  denial_reason text;
  this_hour timestamptz := date_trunc('hour', now());
begin
  select site_key.organization_id, site_key.site_id, site_key.environment,
    site_key.revoked_at, site_key.expires_at, site.is_active
  into found
  from public.site_keys as site_key
  inner join public.sites as site
    on site.id = site_key.site_id and site.organization_id = site_key.organization_id
  where site_key.public_key = p_public_key;
  if found.site_id is null then
    return;
  end if;

  denial_reason := case
    when found.revoked_at is not null then 'revoked_key'
    when found.expires_at is not null and found.expires_at <= now() then 'expired_key'
    when not found.is_active then 'site_inactive'
    when not private.is_widget_host_allowed(found.site_id, found.environment, p_hostname)
      then 'domain_not_allowed'
  end;
  if denial_reason is null then
    return;
  end if;

  insert into public.widget_denial_counts as counts (organization_id, site_id, reason, bucket)
  values (found.organization_id, found.site_id, denial_reason, this_hour)
  on conflict (site_id, reason, bucket)
  do update set denials = least(counts.denials, 2147483646) + 1, last_denied_at = now();

  -- Keep one week. The panel reads the last 24 hours.
  delete from public.widget_denial_counts as counts
  where counts.site_id = found.site_id and counts.bucket < this_hour - interval '7 days';
end;
$$;

revoke all on function private.record_widget_denial(text, text) from public, anon, authenticated, service_role;

-- Same contract as 20261124124228; a refusal of a known key is now counted.
create or replace function public.widget_bootstrap(
  p_public_key text,
  p_hostname text,
  p_client_hash text
)
returns table (
  outcome text,
  retry_after integer,
  organization_id uuid,
  site_id uuid,
  site_key_id uuid,
  environment text,
  site_name text,
  widget_title text,
  locale text,
  accent_color text,
  widget_position text,
  handoff_url text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  wait integer := 0;
  found_site record;
begin
  perform private.assert_client_hash(p_client_hash);

  -- The client pays first, so one client cannot spend a site's whole budget.
  if p_client_hash is not null then
    wait := private.consume_widget_rate_limit(
      'bootstrap:client:' || p_client_hash, 240, 60
    );
    if wait > 0 then
      return query select 'rate_limited'::text, wait, null::uuid, null::uuid,
        null::uuid, null::text, null::text, null::text, null::text, null::text,
        null::text, null::text;
      return;
    end if;
  end if;

  select active.* into found_site
  from public.site_keys as site_key
  cross join lateral private.active_widget_site(site_key.id, p_hostname) as active
  where site_key.public_key = p_public_key;

  if found_site.site_id is null then
    perform private.record_widget_denial(p_public_key, p_hostname);
    return query select 'denied'::text, 0, null::uuid, null::uuid, null::uuid,
      null::text, null::text, null::text, null::text, null::text, null::text,
      null::text;
    return;
  end if;

  if p_client_hash is not null then
    wait := private.consume_widget_rate_limit(
      'bootstrap:site:' || found_site.site_id || ':client:' || p_client_hash, 60, 60
    );
  end if;
  if wait = 0 then
    wait := private.consume_widget_rate_limit(
      'bootstrap:site:' || found_site.site_id, 6000, 60
    );
  end if;
  if wait > 0 then
    return query select 'rate_limited'::text, wait, null::uuid, null::uuid,
      null::uuid, null::text, null::text, null::text, null::text, null::text,
      null::text, null::text;
    return;
  end if;

  return query select 'allowed'::text, 0, found_site.organization_id,
    found_site.site_id, found_site.site_key_id, found_site.environment,
    found_site.site_name, found_site.widget_title, found_site.locale,
    found_site.accent_color, found_site.widget_position, found_site.handoff_url;
end;
$$;

revoke all on function public.widget_bootstrap(text, text, text) from public, anon, authenticated;
grant execute on function public.widget_bootstrap(text, text, text) to service_role;
