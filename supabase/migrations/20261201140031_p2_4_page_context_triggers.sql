-- P2.4: page context, UTM and proactive triggers.
-- A trigger names the page it speaks on, how it starts (page, dwell, scroll,
-- return visit, exit intent), how often it may speak and which form (and,
-- from P2.5 on, which result template) it leads to. Context the host page
-- sends is untrusted: the database keeps only a minimised copy per session.

create table public.widget_triggers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  site_id uuid not null,
  name text not null check (char_length(name) between 2 and 80),
  enabled boolean not null default true,
  priority smallint not null default 0 check (priority between 0 and 100),
  kind text not null
    check (kind in ('page', 'dwell', 'scroll', 'return_visit', 'exit_intent')),
  match_path_prefix text check (match_path_prefix ~ '^/[A-Za-z0-9._~%:/-]{0,199}$'),
  match_utm_source text check (match_utm_source ~ '^[a-z0-9][a-z0-9._-]{0,63}$'),
  match_utm_campaign text check (match_utm_campaign ~ '^[a-z0-9][a-z0-9._-]{0,63}$'),
  match_campaign text check (match_campaign ~ '^[a-z0-9][a-z0-9._-]{0,63}$'),
  match_referrer_host text check (match_referrer_host ~ '^[a-z0-9][a-z0-9.-]{0,252}$'),
  match_custom_key text check (match_custom_key ~ '^[a-z][a-z0-9_]{0,31}$'),
  match_custom_value text check (char_length(match_custom_value) between 1 and 64),
  dwell_seconds smallint check (dwell_seconds between 3 and 600),
  scroll_percent smallint check (scroll_percent between 10 and 100),
  cta_text text not null check (char_length(cta_text) between 2 and 80),
  conversion_schema_id uuid,
  -- Contract for P2.5: the key of the result template this context leads to.
  result_template_key text check (result_template_key ~ '^[a-z][a-z0-9_]{1,63}$'),
  max_per_window smallint not null default 1 check (max_per_window between 1 and 3),
  window_hours smallint not null default 24 check (window_hours between 1 and 720),
  quiet_start_hour smallint check (quiet_start_hour between 0 and 23),
  quiet_end_hour smallint check (quiet_end_hour between 0 and 23),
  time_zone text not null default 'Europe/Istanbul'
    check (char_length(time_zone) between 1 and 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'dwell') = (dwell_seconds is not null)),
  check ((kind = 'scroll') = (scroll_percent is not null)),
  check ((quiet_start_hour is null) = (quiet_end_hour is null)),
  check ((match_custom_key is null) = (match_custom_value is null)),
  check (conversion_schema_id is not null or result_template_key is not null),
  foreign key (organization_id, site_id)
    references public.sites (organization_id, id) on delete cascade,
  -- The form must belong to the same tenant and site as the trigger.
  foreign key (conversion_schema_id, organization_id, site_id)
    references public.conversion_schemas (id, organization_id, site_id) on delete cascade
);

create index widget_triggers_site_idx
  on public.widget_triggers (site_id, enabled, priority desc);
create index widget_triggers_organization_idx
  on public.widget_triggers (organization_id);
create index widget_triggers_schema_idx
  on public.widget_triggers (conversion_schema_id);

create function private.check_widget_trigger()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- An unknown time zone raises here instead of silencing the widget later.
  perform now() at time zone new.time_zone;
  new.updated_at := now();
  return new;
exception when invalid_parameter_value then
  raise exception 'invalid_time_zone' using errcode = '22023';
end;
$$;
revoke all on function private.check_widget_trigger() from public, anon, authenticated;

create trigger widget_triggers_check
before insert or update on public.widget_triggers
for each row execute function private.check_widget_trigger();

alter table public.widget_triggers enable row level security;
revoke all on table public.widget_triggers from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.widget_triggers to authenticated;
grant select, insert, update, delete on table public.widget_triggers to service_role;

create policy widget_triggers_member_select on public.widget_triggers
for select to authenticated
using ((select private.has_organization_role(organization_id,
  array['owner', 'admin', 'editor', 'sales', 'viewer'])));
create policy widget_triggers_editor_insert on public.widget_triggers
for insert to authenticated
with check ((select private.has_organization_role(organization_id,
  array['owner', 'admin', 'editor'])));
create policy widget_triggers_editor_update on public.widget_triggers
for update to authenticated
using ((select private.has_organization_role(organization_id,
  array['owner', 'admin', 'editor'])))
with check ((select private.has_organization_role(organization_id,
  array['owner', 'admin', 'editor'])));
create policy widget_triggers_editor_delete on public.widget_triggers
for delete to authenticated
using ((select private.has_organization_role(organization_id,
  array['owner', 'admin', 'editor'])));

-- Minimised page context of a widget session. Title is masked and bounded by
-- the application; no query string, UTM term/content or custom context.
alter table public.widget_sessions
  add column page_context jsonb
    check (page_context is null or (jsonb_typeof(page_context) = 'object'
      and pg_column_size(page_context) <= 1024)),
  add column trigger_id uuid references public.widget_triggers (id) on delete set null,
  add column context_updated_at timestamptz;

create index widget_sessions_trigger_idx on public.widget_sessions (trigger_id);

create function public.record_widget_page_context(
  p_session_id uuid,
  p_context jsonb,
  p_trigger_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.widget_sessions;
  item record;
begin
  select * into target from public.widget_sessions
  where id = p_session_id and revoked_at is null and expires_at > now();
  if target.id is null then
    raise exception 'session_not_live' using errcode = '42501';
  end if;
  if jsonb_typeof(p_context) <> 'object' then
    raise exception 'invalid_page_context' using errcode = '22023';
  end if;
  for item in select key, value from jsonb_each(p_context) loop
    if item.key not in ('path', 'title', 'referrerHost', 'utmSource', 'utmMedium', 'utmCampaign', 'campaign')
      or jsonb_typeof(item.value) not in ('string', 'null')
      or char_length(item.value #>> '{}') > 200
      or (item.value #>> '{}') ~ '@'
      or (item.value #>> '{}') ~ '[0-9][0-9 ().-]{6,}[0-9]'
    then
      raise exception 'invalid_page_context' using errcode = '22023';
    end if;
  end loop;
  if p_trigger_id is not null and not exists (
    select 1 from public.widget_triggers as trigger_row
    where trigger_row.id = p_trigger_id
      and trigger_row.site_id = target.site_id
      and trigger_row.organization_id = target.organization_id
      and trigger_row.enabled
  ) then
    raise exception 'trigger_denied' using errcode = '42501';
  end if;
  update public.widget_sessions
  set page_context = p_context,
      trigger_id = coalesce(p_trigger_id, trigger_id),
      context_updated_at = now()
  where id = target.id;
end;
$$;

revoke all on function public.record_widget_page_context(uuid, jsonb, uuid)
  from public, anon, authenticated;
grant execute on function public.record_widget_page_context(uuid, jsonb, uuid)
  to service_role;
