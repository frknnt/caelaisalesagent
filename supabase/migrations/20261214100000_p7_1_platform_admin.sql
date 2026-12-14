-- P7.1 Cael management panel (platform admin).
--
-- The platform role is the one deliberate exception to tenant isolation, so it
-- is narrow on purpose:
--
-- * Staff live in `private.platform_staff`. No API role can read or write the
--   table; rows are added and revoked only by the service-role operator
--   through `platform_grant_staff` / `platform_revoke_staff`.
-- * Every platform RPC needs an active, unrevoked staff row, an active session
--   and an MFA (AAL2) session. A missing or revoked row is denied before the
--   MFA check, so a non-staff user never learns that the panel exists.
-- * Reads return tenant metadata only (plan, usage, limits, sites, counts).
--   Conversation content stays behind the customer's `support_access_grants`
--   and the existing audited `support_read_conversation`.
-- * Writes run only through these security-definer RPCs. Each one needs a
--   reason code and a written justification, and records the staff member,
--   tenant, before and after values in `private.platform_admin_actions` plus a
--   tenant-visible `audit_events` row. No table grant is opened to staff.

-- Staff ---------------------------------------------------------------------------
create table private.platform_staff (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  role text not null check (role in ('platform_admin', 'platform_support', 'platform_billing')),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  check (revoked_at is null or revoked_at >= created_at)
);
revoke all on table private.platform_staff from public, anon, authenticated, service_role;

-- Append-only log of every platform write, with the free-text justification and
-- before/after values that `audit_events` metadata is not allowed to hold.
create table private.platform_admin_actions (
  id uuid primary key default gen_random_uuid(),
  staff_user_id uuid references public.profiles (id) on delete set null,
  staff_role text not null check (staff_role in ('platform_admin', 'platform_support', 'platform_billing', 'operator')),
  organization_id uuid references public.organizations (id) on delete restrict,
  action text not null check (char_length(action) <= 80 and action ~ '^platform(\.[a-z][a-z0-9_]*)+$'),
  target_type text not null check (target_type ~ '^[a-z][a-z0-9_]{0,39}$'),
  target_id uuid,
  reason_code text not null check (reason_code ~ '^[A-Z0-9_]{3,64}$'),
  justification text not null check (char_length(btrim(justification)) between 10 and 500),
  before_value jsonb,
  after_value jsonb,
  created_at timestamptz not null default clock_timestamp()
);
create index platform_admin_actions_created_idx on private.platform_admin_actions (created_at desc, id);
create index platform_admin_actions_organization_idx
  on private.platform_admin_actions (organization_id, created_at desc);
create index platform_admin_actions_staff_idx on private.platform_admin_actions (staff_user_id);
revoke all on table private.platform_admin_actions from public, anon, authenticated, service_role;

create function private.reject_platform_action_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'platform_action_immutable' using errcode = '42501';
end;
$$;

create trigger platform_admin_actions_append_only
before update or delete on private.platform_admin_actions
for each row execute function private.reject_platform_action_mutation();

-- Authorization helpers ------------------------------------------------------------

-- The caller's active platform role, or null. Needs an active session.
create function private.platform_staff_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select s.role
  from private.platform_staff s
  where s.user_id = (select auth.uid())
    and s.revoked_at is null
    and (select private.has_active_session());
$$;

-- AAL comes from the signed JWT. Anything other than aal2 is not MFA.
create function private.platform_session_is_mfa()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2';
$$;

create function private.require_platform_role(p_roles text[])
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  staff_role text := private.platform_staff_role();
begin
  if staff_role is null or not (staff_role = any (p_roles)) then
    raise exception 'platform_access_denied' using errcode = '42501';
  end if;
  if not private.platform_session_is_mfa() then
    raise exception 'platform_mfa_required' using errcode = '42501';
  end if;
  return staff_role;
end;
$$;

-- Writes the platform log row and the tenant-visible audit row.
create function private.record_platform_action(
  p_staff_role text,
  p_organization_id uuid,
  p_action text,
  p_target_type text,
  p_target_id uuid,
  p_reason_code text,
  p_justification text,
  p_before jsonb,
  p_after jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  action_id uuid;
begin
  if p_reason_code is null or p_reason_code !~ '^[A-Z0-9_]{3,64}$' then
    raise exception 'platform_reason_invalid' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_justification, ''))) not between 10 and 500 then
    raise exception 'platform_justification_required' using errcode = '22023';
  end if;
  insert into private.platform_admin_actions (
    staff_user_id, staff_role, organization_id, action, target_type, target_id,
    reason_code, justification, before_value, after_value
  ) values (
    (select auth.uid()), p_staff_role, p_organization_id, p_action, p_target_type, p_target_id,
    p_reason_code, btrim(p_justification), p_before, p_after
  ) returning id into action_id;
  if p_organization_id is not null then
    insert into public.audit_events (
      organization_id, actor_type, actor_user_id, action, entity_type, entity_id, outcome, metadata
    ) values (
      p_organization_id,
      case when (select auth.uid()) is null then 'system' else 'user' end,
      (select auth.uid()), p_action, p_target_type, p_target_id, 'success',
      jsonb_build_object('platform_action_id', action_id, 'reason_code', p_reason_code,
        'platform_role', p_staff_role)
    );
  end if;
  return action_id;
end;
$$;

-- Panel context: role and MFA state for staff, null for everyone else.
create function public.platform_context()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when r.role is null then null
    else jsonb_build_object('role', r.role, 'mfa', private.platform_session_is_mfa(),
      'user_id', (select auth.uid()))
  end
  from (select private.platform_staff_role() as role) r;
$$;

-- Staff provisioning: service-role operator only ------------------------------------

create function public.platform_grant_staff(p_user_id uuid, p_role text, p_justification text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous private.platform_staff;
begin
  if p_role not in ('platform_admin', 'platform_support', 'platform_billing') then
    raise exception 'platform_role_invalid' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'platform_user_not_found' using errcode = '22023';
  end if;
  select * into previous from private.platform_staff where user_id = p_user_id;
  insert into private.platform_staff (user_id, role)
  values (p_user_id, p_role)
  on conflict (user_id) do update set role = excluded.role, revoked_at = null;
  perform private.record_platform_action('operator', null, 'platform.staff_granted', 'platform_staff',
    p_user_id, 'STAFF_PROVISIONED', p_justification,
    case when previous.user_id is null then null
      else jsonb_build_object('role', previous.role, 'revoked_at', previous.revoked_at) end,
    jsonb_build_object('role', p_role));
end;
$$;

create function public.platform_revoke_staff(p_user_id uuid, p_justification text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous private.platform_staff;
begin
  select * into previous from private.platform_staff where user_id = p_user_id and revoked_at is null;
  if previous.user_id is null then
    raise exception 'platform_staff_not_found' using errcode = '22023';
  end if;
  update private.platform_staff set revoked_at = now() where user_id = p_user_id;
  perform private.record_platform_action('operator', null, 'platform.staff_revoked', 'platform_staff',
    p_user_id, 'STAFF_REVOKED', p_justification,
    jsonb_build_object('role', previous.role), jsonb_build_object('revoked', true));
end;
$$;

create function public.platform_list_staff()
returns table (user_id uuid, display_name text, role text, created_at timestamptz, revoked_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_platform_role(array['platform_admin']);
  return query
  select s.user_id, p.display_name, s.role, s.created_at, s.revoked_at
  from private.platform_staff s
  join public.profiles p on p.id = s.user_id
  order by s.revoked_at nulls first, s.created_at;
end;
$$;

-- Tenant metadata -----------------------------------------------------------------

create function public.platform_organizations(p_search text default null)
returns table (
  organization_id uuid,
  name text,
  slug text,
  created_at timestamptz,
  plan_id text,
  plan_name text,
  subscription_status text,
  billing_mode text,
  site_count integer,
  member_count integer,
  conversations_30d integer,
  last_activity_at timestamptz,
  limits_reached integer,
  active_overrides integer,
  active_support_grants integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  needle text := nullif(btrim(coalesce(p_search, '')), '');
begin
  perform private.require_platform_role(array['platform_admin', 'platform_support', 'platform_billing']);
  if needle is not null and char_length(needle) > 80 then
    raise exception 'platform_search_invalid' using errcode = '22023';
  end if;
  return query
  select o.id, o.name, o.slug, o.created_at, s.plan_id, bp.name, s.status, s.billing_mode,
    (select count(*)::integer from public.sites x where x.organization_id = o.id),
    (select count(*)::integer from public.memberships m where m.organization_id = o.id),
    (select count(*)::integer from public.conversations c
      where c.organization_id = o.id and c.last_message_at >= now() - interval '30 days'),
    (select max(c.last_message_at) from public.conversations c where c.organization_id = o.id),
    coalesce((
      select count(*)::integer
      from unnest(array['agent','site','message','ingestion','storage','seat','connector','llm_cost_micros']::text[]) as mt(metric)
      cross join lateral private.effective_entitlement(o.id, s.plan_id, mt.metric, now()) e
      where e.hard_limit is not null
        and private.metric_usage(o.id, mt.metric, s.current_period_start) >= e.hard_limit
    ), 0),
    (select count(*)::integer from public.entitlement_overrides eo
      where eo.organization_id = o.id and eo.revoked_at is null
        and (eo.expires_at is null or eo.expires_at > now())),
    (select count(*)::integer from public.support_access_grants g
      where g.organization_id = o.id and g.revoked_at is null
        and now() >= g.starts_at and now() < g.expires_at)
  from public.organizations o
  left join public.billing_subscriptions s on s.organization_id = o.id
  left join public.billing_plans bp on bp.id = s.plan_id
  where needle is null
    or o.name ilike '%' || needle || '%'
    or o.public_name ilike '%' || needle || '%'
    or o.slug ilike '%' || needle || '%'
  order by o.created_at desc, o.id
  limit 200;
end;
$$;

create function public.platform_organization_detail(p_organization_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  org public.organizations;
  sub public.billing_subscriptions;
begin
  perform private.require_platform_role(array['platform_admin', 'platform_support', 'platform_billing']);
  select * into org from public.organizations where id = p_organization_id;
  if org.id is null then
    raise exception 'platform_organization_not_found' using errcode = '22023';
  end if;
  select * into sub from public.billing_subscriptions where organization_id = org.id;
  return jsonb_build_object(
    'organization', jsonb_build_object('id', org.id, 'name', org.name, 'public_name', org.public_name,
      'slug', org.slug, 'created_at', org.created_at),
    'subscription', case when sub.organization_id is null then null else jsonb_build_object(
      'plan_id', sub.plan_id,
      'plan_name', (select bp.name from public.billing_plans bp where bp.id = sub.plan_id),
      'status', sub.status, 'billing_mode', sub.billing_mode,
      'current_period_start', sub.current_period_start, 'current_period_end', sub.current_period_end,
      'version', sub.version) end,
    'usage', coalesce((
      select jsonb_agg(jsonb_build_object('metric', mt.metric,
        'used', private.metric_usage(org.id, mt.metric, sub.current_period_start),
        'soft_limit', e.soft_limit, 'hard_limit', e.hard_limit,
        'grace_amount', e.grace_amount, 'overridden', e.overridden) order by mt.ord)
      from unnest(array['agent','site','message','ingestion','storage','seat','connector','llm_cost_micros']::text[])
        with ordinality as mt(metric, ord)
      cross join lateral private.effective_entitlement(org.id, sub.plan_id, mt.metric, now()) e
      where sub.organization_id is not null
    ), '[]'::jsonb),
    'overrides', coalesce((
      select jsonb_agg(jsonb_build_object('id', eo.id, 'metric', eo.metric,
        'soft_limit', eo.soft_limit, 'hard_limit', eo.hard_limit, 'grace_amount', eo.grace_amount,
        'reason_code', eo.reason_code, 'expires_at', eo.expires_at, 'created_at', eo.created_at)
        order by eo.metric)
      from public.entitlement_overrides eo
      where eo.organization_id = org.id and eo.revoked_at is null
        and (eo.expires_at is null or eo.expires_at > now())
    ), '[]'::jsonb),
    'plans', coalesce((
      select jsonb_agg(jsonb_build_object('id', bp.id, 'name', bp.name, 'billing_mode', bp.billing_mode)
        order by bp.created_at, bp.id)
      from public.billing_plans bp where bp.active
    ), '[]'::jsonb),
    'sites', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'is_active', x.is_active,
        'created_at', x.created_at,
        'hostname', (select d.hostname from public.domains d
          where d.site_id = x.id order by d.is_primary desc, d.created_at limit 1),
        'conversations_30d', (select count(*) from public.conversations c
          where c.organization_id = org.id and c.site_id = x.id
            and c.last_message_at >= now() - interval '30 days'),
        'last_message_at', (select max(c.last_message_at) from public.conversations c
          where c.organization_id = org.id and c.site_id = x.id))
        order by x.created_at, x.id)
      from public.sites x where x.organization_id = org.id
    ), '[]'::jsonb),
    'members', coalesce((
      select jsonb_object_agg(r.role, r.total)
      from (select m.role, count(*) as total from public.memberships m
        where m.organization_id = org.id group by m.role) r
    ), '{}'::jsonb),
    'support_grants', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'support_user', p.display_name,
        'reason', g.reason, 'starts_at', g.starts_at, 'expires_at', g.expires_at,
        'revoked_at', g.revoked_at) order by g.starts_at desc)
      from public.support_access_grants g
      join public.profiles p on p.id = g.support_user_id
      where g.organization_id = org.id and g.starts_at > now() - interval '30 days'
    ), '[]'::jsonb)
  );
end;
$$;

-- Plan and limits -----------------------------------------------------------------

create function public.platform_change_plan(
  p_organization_id uuid,
  p_plan_id text,
  p_reason_code text,
  p_justification text
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
  previous_plan text;
  new_version bigint;
begin
  select plan_id into previous_plan from public.billing_subscriptions
  where organization_id = p_organization_id;
  if previous_plan is null then
    raise exception 'platform_organization_not_found' using errcode = '22023';
  end if;
  if previous_plan = p_plan_id then
    raise exception 'platform_plan_unchanged' using errcode = '22023';
  end if;
  new_version := public.change_subscription_plan(p_organization_id, p_plan_id, p_reason_code);
  perform private.record_platform_action(staff_role, p_organization_id, 'platform.plan_changed',
    'billing_subscription', null, p_reason_code, p_justification,
    jsonb_build_object('plan_id', previous_plan),
    jsonb_build_object('plan_id', p_plan_id, 'version', new_version));
  return new_version;
end;
$$;

create function public.platform_set_entitlement_override(
  p_organization_id uuid,
  p_metric text,
  p_soft_limit bigint,
  p_hard_limit bigint,
  p_grace_amount bigint,
  p_expires_at timestamptz,
  p_reason_code text,
  p_justification text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
  previous public.entitlement_overrides;
  override_id uuid;
begin
  if not exists (select 1 from public.organizations where id = p_organization_id) then
    raise exception 'platform_organization_not_found' using errcode = '22023';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    raise exception 'entitlement_override_invalid' using errcode = '22023';
  end if;
  if p_soft_limit is null and p_hard_limit is null and p_grace_amount is null then
    raise exception 'entitlement_override_invalid' using errcode = '22023';
  end if;
  select * into previous from public.entitlement_overrides
  where organization_id = p_organization_id and metric = p_metric and revoked_at is null;
  -- Validate the justification before the override takes effect.
  if char_length(btrim(coalesce(p_justification, ''))) not between 10 and 500 then
    raise exception 'platform_justification_required' using errcode = '22023';
  end if;
  override_id := public.set_entitlement_override(p_organization_id, p_metric, p_soft_limit,
    p_hard_limit, p_grace_amount, p_reason_code, p_expires_at);
  perform private.record_platform_action(staff_role, p_organization_id,
    'platform.entitlement_override_set', 'entitlement_override', override_id,
    p_reason_code, p_justification,
    case when previous.id is null then null else jsonb_build_object('metric', previous.metric,
      'soft_limit', previous.soft_limit, 'hard_limit', previous.hard_limit,
      'grace_amount', previous.grace_amount, 'expires_at', previous.expires_at) end,
    jsonb_build_object('metric', p_metric, 'soft_limit', p_soft_limit, 'hard_limit', p_hard_limit,
      'grace_amount', p_grace_amount, 'expires_at', p_expires_at));
  return override_id;
end;
$$;

create function public.platform_revoke_entitlement_override(
  p_organization_id uuid,
  p_metric text,
  p_reason_code text,
  p_justification text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
  previous public.entitlement_overrides;
begin
  select * into previous from public.entitlement_overrides
  where organization_id = p_organization_id and metric = p_metric and revoked_at is null
  for update;
  if previous.id is null then
    raise exception 'platform_override_not_found' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_justification, ''))) not between 10 and 500 then
    raise exception 'platform_justification_required' using errcode = '22023';
  end if;
  update public.entitlement_overrides set revoked_at = clock_timestamp() where id = previous.id;
  perform private.record_platform_action(staff_role, p_organization_id,
    'platform.entitlement_override_revoked', 'entitlement_override', previous.id,
    p_reason_code, p_justification,
    jsonb_build_object('metric', previous.metric, 'soft_limit', previous.soft_limit,
      'hard_limit', previous.hard_limit, 'grace_amount', previous.grace_amount,
      'expires_at', previous.expires_at),
    null);
end;
$$;

-- Pilot program -------------------------------------------------------------------

create function public.platform_pilot_sites()
returns table (
  pilot_site_id uuid,
  organization_id uuid,
  organization_name text,
  site_name text,
  vertical text,
  evidence_kind text,
  status text,
  setup_minutes integer,
  baseline_recorded boolean,
  participation_consent boolean,
  open_issues integer,
  critical_issues integer,
  interviews integer,
  paid_intent integer,
  last_review_week date,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_platform_role(array['platform_admin', 'platform_support']);
  return query
  select ps.id, ps.organization_id, o.name, x.name, ps.vertical, ps.evidence_kind, ps.status,
    case when ps.setup_completed_at is null then null
      else (extract(epoch from ps.setup_completed_at - ps.setup_started_at) / 60)::integer end,
    ps.baseline_period_start is not null,
    coalesce((select k.granted from public.pilot_consents k
      where k.pilot_site_id = ps.id and k.purpose = 'pilot_participation'
      order by k.recorded_at desc limit 1), false),
    (select count(*)::integer from public.pilot_issues i
      where i.pilot_site_id = ps.id and i.status <> 'resolved'),
    (select count(*)::integer from public.pilot_issues i
      where i.pilot_site_id = ps.id and i.status <> 'resolved' and i.severity = 'critical'),
    (select count(*)::integer from public.pilot_interviews v where v.pilot_site_id = ps.id),
    (select count(*)::integer from public.pilot_interviews v
      where v.pilot_site_id = ps.id and v.paid_continuation = 'yes'),
    (select max(w.week_start) from public.pilot_weekly_reviews w where w.pilot_site_id = ps.id),
    ps.created_at
  from public.pilot_sites ps
  join public.organizations o on o.id = ps.organization_id
  join public.sites x on x.id = ps.site_id
  order by ps.created_at desc, ps.id;
end;
$$;

create function public.platform_set_pilot_status(
  p_pilot_site_id uuid,
  p_status text,
  p_reason_code text,
  p_justification text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_support']);
  target public.pilot_sites;
begin
  if p_status not in ('planned', 'onboarding', 'live', 'paused', 'churned') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  select * into target from public.pilot_sites where id = p_pilot_site_id for update;
  if target.id is null then
    raise exception 'platform_pilot_not_found' using errcode = '22023';
  end if;
  if target.status = p_status then
    raise exception 'platform_pilot_status_unchanged' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_justification, ''))) not between 10 and 500 then
    raise exception 'platform_justification_required' using errcode = '22023';
  end if;
  update public.pilot_sites set status = p_status where id = target.id;
  perform private.record_platform_action(staff_role, target.organization_id,
    'platform.pilot_status_changed', 'pilot_site', target.id, p_reason_code, p_justification,
    jsonb_build_object('status', target.status), jsonb_build_object('status', p_status));
  return p_status;
end;
$$;

-- Marketplace review --------------------------------------------------------------

-- Platform admins with MFA review templates alongside the legacy reviewer list.
create or replace function private.is_marketplace_reviewer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.has_active_session()) and (
    exists (select 1 from public.marketplace_reviewers r where r.user_id = (select auth.uid()))
    or (
      exists (select 1 from private.platform_staff s
        where s.user_id = (select auth.uid()) and s.revoked_at is null and s.role = 'platform_admin')
      and private.platform_session_is_mfa()
    )
  );
$$;

create function public.platform_marketplace_queue()
returns table (
  version_id uuid,
  template_id uuid,
  template_name text,
  description text,
  partner_name text,
  version integer,
  author_organization text,
  scan_status text,
  finding_count integer,
  review_status text,
  review_note text,
  reviewed_at timestamptz,
  definition jsonb,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_platform_role(array['platform_admin']);
  return query
  select v.id, t.id, t.name, t.description, t.partner_name, v.version, o.name, v.scan_status,
    jsonb_array_length(v.scan_findings), v.review_status, v.review_note, v.reviewed_at,
    v.definition, v.created_at
  from public.flow_template_versions v
  join public.flow_templates t on t.id = v.template_id
  join public.organizations o on o.id = v.owner_organization_id
  where t.visibility = 'public'
    and (v.review_status = 'pending' or v.reviewed_at > now() - interval '30 days')
  order by (v.review_status = 'pending') desc, v.created_at desc
  limit 100;
end;
$$;

create function public.platform_review_template(
  p_version_id uuid,
  p_decision text,
  p_reason_code text,
  p_justification text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin']);
  target public.flow_template_versions;
begin
  select * into target from public.flow_template_versions where id = p_version_id;
  if target.id is null then
    raise exception 'flow_review_permission_denied' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_justification, ''))) not between 10 and 500 then
    raise exception 'platform_justification_required' using errcode = '22023';
  end if;
  perform public.review_flow_template_version(p_version_id, p_decision, p_justification);
  perform private.record_platform_action(staff_role, target.owner_organization_id,
    'platform.template_reviewed', 'flow_template_version', target.id, p_reason_code, p_justification,
    jsonb_build_object('review_status', target.review_status),
    jsonb_build_object('review_status', p_decision));
  return target.id;
end;
$$;

-- Release gate --------------------------------------------------------------------

create function public.platform_release_gate_reports()
returns table (
  report_id uuid,
  organization_id uuid,
  organization_name text,
  site_name text,
  agent_id uuid,
  dataset_version text,
  rubric_version text,
  provider text,
  model text,
  simulated boolean,
  total_cases integer,
  critical_violations integer,
  pass_rate numeric,
  acceptance_threshold numeric,
  passed boolean,
  failures text[],
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_platform_role(array['platform_admin', 'platform_support']);
  return query
  select r.id, r.organization_id, o.name, x.name, r.agent_id, r.dataset_version, r.rubric_version,
    r.provider, r.model, r.simulated, r.total_cases, r.critical_violations, r.pass_rate,
    r.acceptance_threshold, r.passed, r.failures, r.created_at
  from public.release_gate_reports r
  join public.organizations o on o.id = r.organization_id
  join public.sites x on x.id = r.site_id
  order by r.created_at desc, r.id
  limit 200;
end;
$$;

-- Support access ------------------------------------------------------------------

-- Platform support and admin staff with MFA use the customer's grant; the
-- legacy support staff list keeps working.
create or replace function private.has_support_access(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.has_active_session()) and exists (
    select 1 from public.support_access_grants g
    where g.organization_id = p_organization_id
      and g.support_user_id = (select auth.uid())
      and g.revoked_at is null and now() >= g.starts_at and now() < g.expires_at
      and (
        exists (select 1 from private.platform_support_staff s where s.user_id = g.support_user_id)
        or (
          exists (select 1 from private.platform_staff s
            where s.user_id = g.support_user_id and s.revoked_at is null
              and s.role in ('platform_admin', 'platform_support'))
          and private.platform_session_is_mfa()
        )
      )
  );
$$;

create or replace function public.grant_support_access(
  p_organization_id uuid,
  p_support_user_id uuid,
  p_reason text,
  p_hours integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  grant_id uuid;
begin
  perform private.require_privacy_officer(p_organization_id);
  if not exists (select 1 from private.platform_support_staff s where s.user_id = p_support_user_id)
    and not exists (select 1 from private.platform_staff s
      where s.user_id = p_support_user_id and s.revoked_at is null
        and s.role in ('platform_admin', 'platform_support')) then
    raise exception 'not_support_staff' using errcode = '22023';
  end if;
  if p_hours is null or p_hours not between 1 and 72 then
    raise exception 'invalid_support_window' using errcode = '22023';
  end if;
  insert into public.support_access_grants (organization_id, support_user_id, reason, granted_by, expires_at)
  values (p_organization_id, p_support_user_id, p_reason, (select auth.uid()),
    now() + make_interval(hours => p_hours))
  returning id into grant_id;
  perform private.write_row_audit(p_organization_id, 'support.access_granted',
    'support_access_grant', grant_id, jsonb_build_object('reason', p_reason, 'hours', p_hours));
  return grant_id;
end;
$$;

-- Support staff see their own grants; admins see every grant.
create function public.platform_support_grants()
returns table (
  grant_id uuid,
  organization_id uuid,
  organization_name text,
  support_user text,
  is_mine boolean,
  reason text,
  starts_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  active boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_support']);
begin
  return query
  select g.id, g.organization_id, o.name, p.display_name, g.support_user_id = (select auth.uid()),
    g.reason, g.starts_at, g.expires_at, g.revoked_at,
    g.revoked_at is null and now() >= g.starts_at and now() < g.expires_at
  from public.support_access_grants g
  join public.organizations o on o.id = g.organization_id
  join public.profiles p on p.id = g.support_user_id
  where (staff_role = 'platform_admin' or g.support_user_id = (select auth.uid()))
    and g.starts_at > now() - interval '30 days'
  order by (g.revoked_at is null and now() < g.expires_at) desc, g.starts_at desc
  limit 200;
end;
$$;

-- Conversation list (no content) for a tenant the caller holds a grant for.
create function public.platform_support_conversations(p_organization_id uuid)
returns table (
  conversation_id uuid,
  site_name text,
  status text,
  message_count integer,
  started_at timestamptz,
  last_message_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_platform_role(array['platform_admin', 'platform_support']);
  if not private.has_support_access(p_organization_id) then
    raise exception 'support_access_required' using errcode = '42501';
  end if;
  return query
  select c.id, x.name, c.status,
    (select count(*)::integer from public.messages m
      where m.organization_id = c.organization_id and m.conversation_id = c.id),
    c.created_at, c.last_message_at
  from public.conversations c
  join public.sites x on x.id = c.site_id
  where c.organization_id = p_organization_id
  order by c.last_message_at desc, c.id
  limit 50;
end;
$$;

-- Ends a grant early: support staff their own, admins any.
create function public.platform_end_support_grant(
  p_grant_id uuid,
  p_reason_code text,
  p_justification text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_support']);
  target public.support_access_grants;
begin
  select * into target from public.support_access_grants where id = p_grant_id for update;
  if target.id is null
    or (staff_role <> 'platform_admin' and target.support_user_id <> (select auth.uid())) then
    raise exception 'platform_access_denied' using errcode = '42501';
  end if;
  if target.revoked_at is not null or now() >= target.expires_at then
    raise exception 'platform_grant_inactive' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_justification, ''))) not between 10 and 500 then
    raise exception 'platform_justification_required' using errcode = '22023';
  end if;
  update public.support_access_grants
  set revoked_at = now(), revoked_by = (select auth.uid())
  where id = target.id;
  perform private.record_platform_action(staff_role, target.organization_id,
    'platform.support_grant_ended', 'support_access_grant', target.id, p_reason_code, p_justification,
    jsonb_build_object('expires_at', target.expires_at), jsonb_build_object('revoked', true));
end;
$$;

-- Action log ----------------------------------------------------------------------

-- Admins read every platform action; support and billing staff read their own.
create function public.platform_action_log(p_organization_id uuid default null)
returns table (
  action_id uuid,
  staff_name text,
  staff_role text,
  organization_id uuid,
  organization_name text,
  action text,
  target_type text,
  target_id uuid,
  reason_code text,
  justification text,
  before_value jsonb,
  after_value jsonb,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_role text := private.require_platform_role(
    array['platform_admin', 'platform_support', 'platform_billing']);
begin
  return query
  select a.id, coalesce(p.display_name, 'Operatör'), a.staff_role, a.organization_id, o.name,
    a.action, a.target_type, a.target_id, a.reason_code, a.justification,
    a.before_value, a.after_value, a.created_at
  from private.platform_admin_actions a
  left join public.profiles p on p.id = a.staff_user_id
  left join public.organizations o on o.id = a.organization_id
  where (p_organization_id is null or a.organization_id = p_organization_id)
    and (caller_role = 'platform_admin' or a.staff_user_id = (select auth.uid()))
  order by a.created_at desc, a.id
  limit 200;
end;
$$;

-- Grants --------------------------------------------------------------------------

revoke all on function private.reject_platform_action_mutation() from public, anon, authenticated, service_role;
revoke all on function private.platform_staff_role() from public, anon, authenticated, service_role;
revoke all on function private.platform_session_is_mfa() from public, anon, service_role;
grant execute on function private.platform_session_is_mfa() to authenticated;
revoke all on function private.require_platform_role(text[]) from public, anon, authenticated, service_role;
revoke all on function private.record_platform_action(text, uuid, text, text, uuid, text, text, jsonb, jsonb)
  from public, anon, authenticated, service_role;
revoke all on function private.is_marketplace_reviewer() from public, anon, service_role;
grant execute on function private.is_marketplace_reviewer() to authenticated;
revoke all on function private.has_support_access(uuid) from public, anon, authenticated, service_role;

revoke all on function public.platform_context() from public, anon, authenticated, service_role;
revoke all on function public.platform_grant_staff(uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function public.platform_revoke_staff(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.platform_list_staff() from public, anon, authenticated, service_role;
revoke all on function public.platform_organizations(text) from public, anon, authenticated, service_role;
revoke all on function public.platform_organization_detail(uuid) from public, anon, authenticated, service_role;
revoke all on function public.platform_change_plan(uuid, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.platform_set_entitlement_override(uuid, text, bigint, bigint, bigint, timestamptz, text, text)
  from public, anon, authenticated, service_role;
revoke all on function public.platform_revoke_entitlement_override(uuid, text, text, text)
  from public, anon, authenticated, service_role;
revoke all on function public.platform_pilot_sites() from public, anon, authenticated, service_role;
revoke all on function public.platform_set_pilot_status(uuid, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.platform_marketplace_queue() from public, anon, authenticated, service_role;
revoke all on function public.platform_review_template(uuid, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.platform_release_gate_reports() from public, anon, authenticated, service_role;
revoke all on function public.grant_support_access(uuid, uuid, text, integer) from public, anon, authenticated, service_role;
revoke all on function public.platform_support_grants() from public, anon, authenticated, service_role;
revoke all on function public.platform_support_conversations(uuid) from public, anon, authenticated, service_role;
revoke all on function public.platform_end_support_grant(uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function public.platform_action_log(uuid) from public, anon, authenticated, service_role;

-- Signed-in staff act with their own session; the role and MFA checks are inside.
grant execute on function public.platform_context() to authenticated;
grant execute on function public.platform_list_staff() to authenticated;
grant execute on function public.platform_organizations(text) to authenticated;
grant execute on function public.platform_organization_detail(uuid) to authenticated;
grant execute on function public.platform_change_plan(uuid, text, text, text) to authenticated;
grant execute on function public.platform_set_entitlement_override(uuid, text, bigint, bigint, bigint, timestamptz, text, text)
  to authenticated;
grant execute on function public.platform_revoke_entitlement_override(uuid, text, text, text) to authenticated;
grant execute on function public.platform_pilot_sites() to authenticated;
grant execute on function public.platform_set_pilot_status(uuid, text, text, text) to authenticated;
grant execute on function public.platform_marketplace_queue() to authenticated;
grant execute on function public.platform_review_template(uuid, text, text, text) to authenticated;
grant execute on function public.platform_release_gate_reports() to authenticated;
grant execute on function public.grant_support_access(uuid, uuid, text, integer) to authenticated;
grant execute on function public.platform_support_grants() to authenticated;
grant execute on function public.platform_support_conversations(uuid) to authenticated;
grant execute on function public.platform_end_support_grant(uuid, text, text) to authenticated;
grant execute on function public.platform_action_log(uuid) to authenticated;
-- Operator only: staff provisioning never runs from a browser session.
grant execute on function public.platform_grant_staff(uuid, text, text) to service_role;
grant execute on function public.platform_revoke_staff(uuid, text) to service_role;
