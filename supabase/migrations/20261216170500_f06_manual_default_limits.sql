-- F06. The internal plan is not a commercial offer. Preserve finite limits,
-- grace, negotiated overrides, purchases, subscriptions and ledger history.
-- Existing stock above a cap stays in place; only new consumption is blocked.
with caps(metric, ceiling) as (
  values ('agent', 5), ('site', 5), ('seat', 10), ('connector', 10),
    ('message', 3000), ('ingestion', 100), ('storage', 104857600),
    ('credits', 1500), ('llm_cost_micros', 25000000)
)
update public.plan_entitlements e
set hard_limit = greatest(c.ceiling, e.soft_limit)
from caps c
where e.plan_id = 'manual_default' and e.metric = c.metric and e.hard_limit is null;

alter table public.plan_entitlements add constraint manual_default_requires_limit
  check (plan_id <> 'manual_default' or hard_limit is not null) not valid;
alter table public.plan_entitlements validate constraint manual_default_requires_limit;

-- Keep existing role checks, grants and audit trail. Include reply credits.
create or replace function public.platform_set_plan_limits(
  p_plan_id text, p_limits jsonb, p_reason_code text, p_justification text
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
  before_value jsonb := private.plan_limits(p_plan_id);
  entry record;
  soft bigint;
  hard bigint;
  grace bigint;
  affected integer;
begin
  if before_value = '{}'::jsonb then
    raise exception 'platform_plan_not_found' using errcode = '22023';
  end if;
  if p_limits is null or jsonb_typeof(p_limits) <> 'object' or p_limits = '{}'::jsonb then
    raise exception 'platform_limits_invalid' using errcode = '22023';
  end if;
  for entry in select key, value from jsonb_each(p_limits) loop
    if entry.key not in ('agent','site','message','ingestion','storage','seat','connector','llm_cost_micros','credits')
      or jsonb_typeof(entry.value) <> 'object' then
      raise exception 'platform_limits_invalid' using errcode = '22023';
    end if;
    begin
      soft := (entry.value ->> 'soft_limit')::bigint;
      hard := (entry.value ->> 'hard_limit')::bigint;
      grace := coalesce((entry.value ->> 'grace_amount')::bigint, 0);
    exception when others then
      raise exception 'platform_limits_invalid' using errcode = '22023';
    end;
    if (p_plan_id = 'manual_default' and hard is null)
      or (soft is not null and soft < 0) or (hard is not null and hard < 0) or grace < 0
      or (soft is not null and hard is not null and soft > hard) then
      raise exception 'platform_limits_invalid' using errcode = '22023';
    end if;
    update public.plan_entitlements
    set soft_limit = soft, hard_limit = hard, grace_amount = grace
    where plan_id = p_plan_id and metric = entry.key;
  end loop;
  select count(*) into affected from public.billing_subscriptions where plan_id = p_plan_id;
  perform private.record_platform_action(staff_role, null, 'platform.plan_limits_set',
    'billing_plan', null, p_reason_code, p_justification,
    jsonb_build_object('plan_id', p_plan_id, 'limits', before_value),
    jsonb_build_object('plan_id', p_plan_id, 'limits', private.plan_limits(p_plan_id),
      'subscribers', affected));
  return affected;
end;
$$;

create or replace function public.platform_organizations(p_search text default null)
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
      from unnest(array['agent','site','message','ingestion','storage','seat','connector','llm_cost_micros','credits']::text[]) as mt(metric)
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

create or replace function public.platform_organization_detail(p_organization_id uuid)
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
      from unnest(array['agent','site','message','ingestion','storage','seat','connector','llm_cost_micros','credits']::text[])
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
