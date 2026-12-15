-- P7.2: plan prices, catalog text, hidden plans and add-ons, managed from the
-- Cael management panel. Amounts are integer kuruş in TRY, VAT excluded.
-- The database is the only price source: the site and the customer panel read
-- public_plan_catalog(); nothing infers a price.
--
-- Price lock: a plan assignment records the plan's current price row on the
-- subscription. A later price change writes a new row and leaves existing
-- subscriptions on the old one. Plan limits are not versioned: a limit change
-- applies to every subscriber of the plan.
--
-- Add-ons raise one metric for one billing period. The customer's owner/admin
-- buys them instantly after confirming the shown price; above the monthly cap
-- a purchase waits for Cael approval and raises nothing until approved.

-- Plans ---------------------------------------------------------------------

-- Expand without a column default (zero-downtime rule), then backfill and
-- enforce NOT NULL through a validated check, as the migration runbook says.
alter table public.billing_plans
  add column visibility text check (visibility in ('public', 'hidden')),
  add column recommended boolean,
  add column sort_order integer check (sort_order between 0 and 10000);
alter table public.billing_plans
  alter column visibility set default 'hidden',
  alter column recommended set default false,
  alter column sort_order set default 100;
update public.billing_plans set visibility = 'hidden' where visibility is null;
update public.billing_plans set recommended = false where recommended is null;
update public.billing_plans set sort_order = 100 where sort_order is null;
alter table public.billing_plans add constraint billing_plans_catalog_fields_present
  check (visibility is not null and recommended is not null and sort_order is not null) not valid;
alter table public.billing_plans validate constraint billing_plans_catalog_fields_present;
alter table public.billing_plans
  alter column visibility set not null,
  alter column recommended set not null,
  alter column sort_order set not null;
alter table public.billing_plans drop constraint billing_plans_catalog_fields_present;

-- Hidden plans are offered to one customer: only that customer sees them.
drop policy billing_plans_read on public.billing_plans;
create policy billing_plans_read on public.billing_plans for select to authenticated using (
  active and (
    visibility = 'public'
    or exists (
      select 1 from public.billing_subscriptions s
      where s.plan_id = billing_plans.id
        and (select private.is_organization_member(s.organization_id))
    )
  )
);

create function private.is_feature_list(p_features jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(p_features) = 'array'
    and jsonb_array_length(p_features) <= 12
    and not exists (
      select 1 from jsonb_array_elements(p_features) as item(value)
      where jsonb_typeof(item.value) <> 'string'
        or char_length(btrim(item.value #>> '{}')) not between 1 and 120
    );
$$;

create table private.plan_catalog (
  plan_id text primary key references public.billing_plans (id) on delete cascade,
  audience text not null default '' check (char_length(audience) <= 120),
  description text not null default '' check (char_length(description) <= 300),
  features jsonb not null default '[]'::jsonb check (private.is_feature_list(features)),
  trial_days integer check (trial_days is null or trial_days between 1 and 90),
  updated_at timestamptz not null default clock_timestamp()
);

create table private.plan_prices (
  id uuid primary key default gen_random_uuid(),
  plan_id text not null references public.billing_plans (id) on delete restrict,
  currency text not null default 'TRY' check (currency = 'TRY'),
  monthly_kurus bigint not null check (monthly_kurus between 0 and 100000000000),
  annual_kurus bigint check (annual_kurus is null or annual_kurus between 0 and 1000000000000),
  -- No foreign key: the price history outlives a deleted staff profile.
  created_by uuid,
  created_at timestamptz not null default clock_timestamp(),
  superseded_at timestamptz,
  check (superseded_at is null or superseded_at >= created_at)
);
create unique index plan_prices_one_current_idx
  on private.plan_prices (plan_id) where superseded_at is null;
create index plan_prices_plan_idx on private.plan_prices (plan_id, created_at desc);

-- Price history is append-only: a row may only be closed once.
create function private.reject_plan_price_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE'
    or old.superseded_at is not null
    or new.superseded_at is null
    or (to_jsonb(new) - 'superseded_at') <> (to_jsonb(old) - 'superseded_at')
  then
    raise exception 'plan_price_immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger plan_prices_append_only
before update or delete on private.plan_prices for each row
execute function private.reject_plan_price_mutation();

alter table public.billing_subscriptions
  add column plan_price_id uuid references private.plan_prices (id) on delete restrict;

-- Add-ons -------------------------------------------------------------------

create table private.billing_addons (
  key text primary key check (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  title text not null check (char_length(btrim(title)) between 2 and 80),
  detail text not null default '' check (char_length(detail) <= 200),
  metric text not null check (metric in (
    'agent', 'site', 'message', 'ingestion', 'storage', 'seat', 'connector'
  )),
  quantity bigint not null check (quantity between 1 and 1000000000000),
  price_kurus bigint not null check (price_kurus between 0 and 100000000000),
  active boolean not null default false,
  sort_order integer not null default 100 check (sort_order between 0 and 10000),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);

-- Unpriced definitions matching the panel's add-on list; Cael sets the price
-- and turns each one on.
insert into private.billing_addons (key, title, detail, metric, quantity, price_kurus, sort_order)
values
  ('messages', 'Ek konuşma paketi', 'Bu dönem için ek temsilci yanıtı.', 'message', 1000, 0, 10),
  ('storage', 'Ek bilgi kaynağı alanı', 'Daha fazla belge ve sayfa için depolama.', 'storage', 1073741824, 0, 20),
  ('seat', 'Ek kullanıcı', 'Gelen kutusunda bir kişi daha.', 'seat', 1, 0, 30),
  ('site', 'Ek site', 'Ayrı bir web sitesi için ayrı temsilci.', 'site', 1, 0, 40),
  ('connector', 'Ek bağlantı', 'Bir CRM, takvim veya webhook bağlantısı daha.', 'connector', 1, 0, 50);

create table private.billing_settings (
  id boolean primary key default true check (id),
  addon_monthly_cap integer not null default 3 check (addon_monthly_cap between 0 and 100),
  updated_at timestamptz not null default clock_timestamp()
);
insert into private.billing_settings default values;

create table public.billing_addon_purchases (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  addon_key text not null references private.billing_addons (key) on delete restrict,
  title text not null check (char_length(title) between 2 and 80),
  metric text not null check (metric in (
    'agent', 'site', 'message', 'ingestion', 'storage', 'seat', 'connector'
  )),
  quantity bigint not null check (quantity > 0),
  price_kurus bigint not null check (price_kurus >= 0),
  currency text not null default 'TRY' check (currency = 'TRY'),
  period_start timestamptz not null,
  period_end timestamptz not null,
  status text not null check (status in ('active', 'pending', 'rejected')),
  purchased_by uuid references public.profiles (id) on delete set null,
  price_confirmed_at timestamptz not null,
  decided_at timestamptz,
  invoiced_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  check (period_end > period_start),
  check (invoiced_at is null or status = 'active')
);
create index billing_addon_purchases_tenant_period_idx
  on public.billing_addon_purchases (organization_id, period_start);
create index billing_addon_purchases_open_idx
  on public.billing_addon_purchases (created_at desc)
  where invoiced_at is null and status <> 'rejected';

alter table public.billing_addon_purchases enable row level security;
create policy billing_addon_purchases_tenant_read on public.billing_addon_purchases
  for select to authenticated
  using ((select private.has_organization_role(organization_id, array['owner', 'admin'])));

revoke all on table public.billing_addon_purchases from public, anon, authenticated;
grant select on table public.billing_addon_purchases to authenticated;
grant all on table public.billing_addon_purchases to service_role;

revoke all on table private.plan_catalog, private.plan_prices, private.billing_addons,
  private.billing_settings from public, anon, authenticated, service_role;

-- Entitlements --------------------------------------------------------------

-- Plan limits, then the active admin override, then active add-ons of the
-- period that contains p_at. Unlimited (null) stays unlimited.
create or replace function private.effective_entitlement(
  p_organization_id uuid, p_plan_id text, p_metric text, p_at timestamptz
) returns table(soft_limit bigint, hard_limit bigint, grace_amount bigint, overridden boolean)
language sql stable security definer set search_path = '' as $$
  with addon as (
    select coalesce(sum(a.quantity), 0)::bigint as quantity
    from public.billing_addon_purchases a
    where a.organization_id = p_organization_id and a.metric = p_metric
      and a.status = 'active' and a.period_start <= p_at and a.period_end > p_at
  )
  select coalesce(o.soft_limit, e.soft_limit) + addon.quantity,
    coalesce(o.hard_limit, e.hard_limit) + addon.quantity,
    coalesce(o.grace_amount, e.grace_amount, 0),
    o.id is not null
  from public.plan_entitlements e
  cross join addon
  left join public.entitlement_overrides o
    on o.organization_id = p_organization_id and o.metric = p_metric
    and o.revoked_at is null and (o.expires_at is null or o.expires_at > p_at)
  where e.plan_id = p_plan_id and e.metric = p_metric;
$$;

create function private.current_plan_price(p_plan_id text)
returns uuid language sql stable security definer set search_path = '' as $$
  select id from private.plan_prices where plan_id = p_plan_id and superseded_at is null;
$$;

-- Same contract as P3.3; a plan assignment now locks the plan's current price.
create or replace function public.change_subscription_plan(
  p_organization_id uuid, p_plan_id text, p_reason_code text
) returns bigint language plpgsql security definer set search_path = '' as $$
declare target public.billing_subscriptions;
begin
  if p_reason_code !~ '^[A-Z0-9_]{3,64}$'
    or not exists(select 1 from public.billing_plans p where p.id = p_plan_id and p.active) then
    raise exception 'billing_plan_invalid' using errcode='22023';
  end if;
  select * into target from public.billing_subscriptions
  where organization_id = p_organization_id for update;
  if not found then raise exception 'billing_subscription_missing' using errcode='P0001'; end if;
  if target.billing_mode <> 'manual_invoice' then
    raise exception 'billing_provider_owned' using errcode='P0001';
  end if;
  update public.billing_subscriptions set plan_id = p_plan_id,
    plan_price_id = private.current_plan_price(p_plan_id),
    version = version + 1, updated_at = clock_timestamp()
  where organization_id = p_organization_id returning * into target;
  insert into public.audit_events(organization_id, actor_type, action, entity_type, outcome, metadata)
  values (p_organization_id, 'system', 'billing.plan_changed', 'billing_subscription', 'success',
    jsonb_build_object('reason_code', p_reason_code, 'version', target.version));
  return target.version;
end;
$$;

create function private.plan_limits(p_plan_id text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(e.metric, jsonb_build_object(
    'soft_limit', e.soft_limit, 'hard_limit', e.hard_limit, 'grace_amount', e.grace_amount
  )), '{}'::jsonb)
  from public.plan_entitlements e where e.plan_id = p_plan_id;
$$;

-- Public catalog ------------------------------------------------------------

-- Published plans with a current price and active add-ons, for the pricing
-- page (server side) and the panel. Hidden plans and internal fields never
-- appear.
create function public.public_plan_catalog()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'currency', 'TRY',
    'plans', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'audience', c.audience,
        'description', c.description,
        'features', c.features,
        'trial_days', c.trial_days,
        'recommended', p.recommended,
        'monthly_kurus', pr.monthly_kurus,
        'annual_kurus', pr.annual_kurus,
        'limits', private.plan_limits(p.id)
      ) order by p.sort_order, p.id)
      from public.billing_plans p
      join private.plan_catalog c on c.plan_id = p.id
      join private.plan_prices pr on pr.plan_id = p.id and pr.superseded_at is null
      where p.active and p.visibility = 'public'
    ), '[]'::jsonb),
    'addons', coalesce((
      select jsonb_agg(jsonb_build_object(
        'key', a.key, 'title', a.title, 'detail', a.detail, 'metric', a.metric,
        'quantity', a.quantity, 'price_kurus', a.price_kurus
      ) order by a.sort_order, a.key)
      from private.billing_addons a where a.active
    ), '[]'::jsonb)
  );
$$;

-- Customer: the caller's own plan, its locked price and this period's add-ons.
create function public.billing_plan_summary(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  sub public.billing_subscriptions;
begin
  if not private.is_organization_member(p_organization_id) then
    raise exception 'billing_access_denied' using errcode = '42501';
  end if;
  select * into sub from public.billing_subscriptions where organization_id = p_organization_id;
  if not found then return null; end if;
  return jsonb_build_object(
    'plan_id', sub.plan_id,
    'plan_name', (select p.name from public.billing_plans p where p.id = sub.plan_id),
    'period_start', sub.current_period_start,
    'period_end', sub.current_period_end,
    'monthly_kurus', (select pr.monthly_kurus from private.plan_prices pr where pr.id = sub.plan_price_id),
    'annual_kurus', (select pr.annual_kurus from private.plan_prices pr where pr.id = sub.plan_price_id),
    'can_buy_addons', private.has_organization_role(p_organization_id, array['owner', 'admin']),
    'addons', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'addon_key', a.addon_key, 'title', a.title, 'metric', a.metric,
        'quantity', a.quantity, 'price_kurus', a.price_kurus, 'status', a.status,
        'period_end', a.period_end, 'created_at', a.created_at
      ) order by a.created_at desc)
      from public.billing_addon_purchases a
      where a.organization_id = p_organization_id
        and a.period_start = sub.current_period_start
        and private.has_organization_role(p_organization_id, array['owner', 'admin'])
    ), '[]'::jsonb)
  );
end;
$$;

-- Customer: buy an add-on for the current billing period. The caller sends
-- the price they saw; a stale price is refused instead of charging another.
create function public.purchase_addon(
  p_organization_id uuid, p_addon_key text, p_confirmed_price_kurus bigint
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  addon private.billing_addons;
  sub public.billing_subscriptions;
  cap integer;
  used integer;
  new_status text;
  new_id uuid;
begin
  if not private.has_organization_role(p_organization_id, array['owner', 'admin']) then
    raise exception 'billing_access_denied' using errcode = '42501';
  end if;
  select * into addon from private.billing_addons where key = p_addon_key and active;
  if not found then raise exception 'addon_not_available' using errcode = '22023'; end if;
  if p_confirmed_price_kurus is distinct from addon.price_kurus then
    raise exception 'addon_price_changed' using errcode = '22023';
  end if;
  select * into sub from public.billing_subscriptions
  where organization_id = p_organization_id for update;
  if not found or sub.status <> 'active' then
    raise exception 'billing_subscription_inactive' using errcode = 'P0001';
  end if;
  select addon_monthly_cap into cap from private.billing_settings;
  select count(*) into used from public.billing_addon_purchases a
  where a.organization_id = p_organization_id
    and a.period_start = sub.current_period_start and a.status in ('active', 'pending');
  new_status := case when used >= coalesce(cap, 0) then 'pending' else 'active' end;
  insert into public.billing_addon_purchases (
    organization_id, addon_key, title, metric, quantity, price_kurus,
    period_start, period_end, status, purchased_by, price_confirmed_at, decided_at
  ) values (
    p_organization_id, addon.key, addon.title, addon.metric, addon.quantity, addon.price_kurus,
    sub.current_period_start, sub.current_period_end, new_status, (select auth.uid()),
    clock_timestamp(), case when new_status = 'active' then clock_timestamp() end
  ) returning id into new_id;
  insert into public.audit_events (
    organization_id, actor_type, actor_user_id, action, entity_type, entity_id, outcome, metadata
  ) values (
    p_organization_id, 'user', (select auth.uid()), 'billing.addon_purchased',
    'billing_addon_purchase', new_id, 'success',
    jsonb_build_object('addon_key', addon.key, 'status', new_status)
  );
  return jsonb_build_object('id', new_id, 'status', new_status);
end;
$$;

-- Management panel ----------------------------------------------------------

-- Every plan, hidden ones included, with text, current price and subscribers.
create function public.platform_plan_catalog()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id,
      'name', p.name,
      'active', p.active,
      'visibility', p.visibility,
      'recommended', p.recommended,
      'sort_order', p.sort_order,
      'billing_mode', p.billing_mode,
      'audience', coalesce(c.audience, ''),
      'description', coalesce(c.description, ''),
      'features', coalesce(c.features, '[]'::jsonb),
      'trial_days', c.trial_days,
      'price_id', pr.id,
      'monthly_kurus', pr.monthly_kurus,
      'annual_kurus', pr.annual_kurus,
      'price_since', pr.created_at,
      'limits', private.plan_limits(p.id),
      'subscribers', (select count(*) from public.billing_subscriptions s where s.plan_id = p.id),
      'subscribers_on_old_price', (
        select count(*) from public.billing_subscriptions s
        where s.plan_id = p.id and s.plan_price_id is distinct from pr.id
          and s.plan_price_id is not null
      )
    ) order by p.sort_order, p.id)
    from public.billing_plans p
    left join private.plan_catalog c on c.plan_id = p.id
    left join private.plan_prices pr on pr.plan_id = p.id and pr.superseded_at is null
  ), '[]'::jsonb);
end;
$$;

create function public.platform_save_plan(
  p_plan_id text,
  p_name text,
  p_audience text,
  p_description text,
  p_features jsonb,
  p_visibility text,
  p_recommended boolean,
  p_sort_order integer,
  p_trial_days integer,
  p_active boolean,
  p_reason_code text,
  p_justification text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
  before_row jsonb;
  created boolean := false;
begin
  if p_plan_id is null or p_plan_id !~ '^[a-z][a-z0-9_-]{1,39}$'
    or p_visibility is null or p_visibility not in ('public', 'hidden')
    or char_length(btrim(coalesce(p_name, ''))) not between 2 and 80
    or char_length(coalesce(p_audience, '')) > 120
    or char_length(coalesce(p_description, '')) > 300
    or (p_trial_days is not null and p_trial_days not between 1 and 90)
    or (p_sort_order is not null and p_sort_order not between 0 and 10000)
    or not private.is_feature_list(coalesce(p_features, '[]'::jsonb))
  then
    raise exception 'platform_plan_invalid' using errcode = '22023';
  end if;
  select to_jsonb(p) - 'created_at' into before_row from public.billing_plans p where p.id = p_plan_id;
  if before_row is null then
    created := true;
    insert into public.billing_plans (id, name, billing_mode, active, visibility, recommended, sort_order)
    values (p_plan_id, btrim(p_name), 'manual_invoice', coalesce(p_active, true), 'hidden', false,
      coalesce(p_sort_order, 100));
    -- A new plan starts unlimited and hidden: limits come before publishing.
    insert into public.plan_entitlements (plan_id, metric, soft_limit, hard_limit, grace_amount)
    select p_plan_id, metric, null, null, 0
    from unnest(array['agent','site','message','ingestion','storage','seat','connector','llm_cost_micros']::text[]) as metric;
  end if;
  if p_visibility = 'public' and coalesce(p_active, true) and private.current_plan_price(p_plan_id) is null then
    raise exception 'platform_plan_price_required' using errcode = '22023';
  end if;
  update public.billing_plans set
    name = btrim(p_name),
    active = coalesce(p_active, true),
    visibility = p_visibility,
    recommended = coalesce(p_recommended, false) and p_visibility = 'public',
    sort_order = coalesce(p_sort_order, sort_order)
  where id = p_plan_id;
  if coalesce(p_recommended, false) and p_visibility = 'public' then
    update public.billing_plans set recommended = false where id <> p_plan_id and recommended;
  end if;
  insert into private.plan_catalog (plan_id, audience, description, features, trial_days, updated_at)
  values (p_plan_id, btrim(coalesce(p_audience, '')), btrim(coalesce(p_description, '')),
    coalesce(p_features, '[]'::jsonb), p_trial_days, clock_timestamp())
  on conflict (plan_id) do update set
    audience = excluded.audience, description = excluded.description,
    features = excluded.features, trial_days = excluded.trial_days,
    updated_at = excluded.updated_at;
  perform private.record_platform_action(staff_role, null,
    case when created then 'platform.plan_created' else 'platform.plan_saved' end,
    'billing_plan', null, p_reason_code, p_justification, before_row,
    jsonb_build_object('plan_id', p_plan_id, 'name', btrim(p_name), 'visibility', p_visibility,
      'active', coalesce(p_active, true), 'recommended', coalesce(p_recommended, false)));
  return p_plan_id;
end;
$$;

create function public.platform_set_plan_price(
  p_plan_id text, p_monthly_kurus bigint, p_annual_kurus bigint,
  p_reason_code text, p_justification text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
  previous private.plan_prices;
  new_id uuid;
begin
  if not exists (select 1 from public.billing_plans where id = p_plan_id) then
    raise exception 'platform_plan_not_found' using errcode = '22023';
  end if;
  if p_monthly_kurus is null or p_monthly_kurus < 0 or p_monthly_kurus > 100000000000
    or (p_annual_kurus is not null and (p_annual_kurus < 0 or p_annual_kurus > 1000000000000))
  then
    raise exception 'platform_price_invalid' using errcode = '22023';
  end if;
  select * into previous from private.plan_prices
  where plan_id = p_plan_id and superseded_at is null for update;
  if found and previous.monthly_kurus = p_monthly_kurus
    and previous.annual_kurus is not distinct from p_annual_kurus then
    raise exception 'platform_price_unchanged' using errcode = '22023';
  end if;
  update private.plan_prices set superseded_at = clock_timestamp()
  where plan_id = p_plan_id and superseded_at is null;
  insert into private.plan_prices (plan_id, monthly_kurus, annual_kurus, created_by)
  values (p_plan_id, p_monthly_kurus, p_annual_kurus, (select auth.uid()))
  returning id into new_id;
  -- Subscribers that never had a price (assigned before pricing) take the
  -- first price; everyone with a locked price keeps it.
  update public.billing_subscriptions set plan_price_id = new_id
  where plan_id = p_plan_id and plan_price_id is null;
  perform private.record_platform_action(staff_role, null, 'platform.plan_price_set',
    'plan_price', new_id, p_reason_code, p_justification,
    case when previous.id is null then null else jsonb_build_object(
      'plan_id', p_plan_id, 'monthly_kurus', previous.monthly_kurus,
      'annual_kurus', previous.annual_kurus) end,
    jsonb_build_object('plan_id', p_plan_id, 'monthly_kurus', p_monthly_kurus,
      'annual_kurus', p_annual_kurus));
  return new_id;
end;
$$;

-- p_limits: {"metric": {"soft_limit": n|null, "hard_limit": n|null,
-- "grace_amount": n}}; metrics left out keep their value. Returns the number
-- of subscribers the change applies to.
create function public.platform_set_plan_limits(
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
    if entry.key not in ('agent','site','message','ingestion','storage','seat','connector','llm_cost_micros')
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
    if (soft is not null and soft < 0) or (hard is not null and hard < 0) or grace < 0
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

create function public.platform_addons()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
begin
  return jsonb_build_object(
    'monthly_cap', (select addon_monthly_cap from private.billing_settings),
    'addons', coalesce((
      select jsonb_agg(to_jsonb(a) - 'created_at' order by a.sort_order, a.key)
      from private.billing_addons a
    ), '[]'::jsonb)
  );
end;
$$;

create function public.platform_save_addon(
  p_key text, p_title text, p_detail text, p_metric text, p_quantity bigint,
  p_price_kurus bigint, p_active boolean, p_sort_order integer,
  p_reason_code text, p_justification text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
  before_row jsonb;
begin
  select to_jsonb(a) - 'created_at' - 'updated_at' into before_row
  from private.billing_addons a where a.key = p_key;
  begin
    insert into private.billing_addons (key, title, detail, metric, quantity, price_kurus, active, sort_order)
    values (p_key, btrim(p_title), btrim(coalesce(p_detail, '')), p_metric, p_quantity,
      p_price_kurus, coalesce(p_active, false), coalesce(p_sort_order, 100))
    on conflict (key) do update set
      title = excluded.title, detail = excluded.detail, metric = excluded.metric,
      quantity = excluded.quantity, price_kurus = excluded.price_kurus,
      active = excluded.active, sort_order = excluded.sort_order,
      updated_at = clock_timestamp();
  exception when check_violation or not_null_violation then
    raise exception 'platform_addon_invalid' using errcode = '22023';
  end;
  perform private.record_platform_action(staff_role, null,
    case when before_row is null then 'platform.addon_created' else 'platform.addon_saved' end,
    'billing_addon', null, p_reason_code, p_justification, before_row,
    jsonb_build_object('key', p_key, 'metric', p_metric, 'quantity', p_quantity,
      'price_kurus', p_price_kurus, 'active', coalesce(p_active, false)));
  return p_key;
end;
$$;

create function public.platform_set_addon_cap(
  p_cap integer, p_reason_code text, p_justification text
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
  previous integer;
begin
  if p_cap is null or p_cap not between 0 and 100 then
    raise exception 'platform_addon_cap_invalid' using errcode = '22023';
  end if;
  select addon_monthly_cap into previous from private.billing_settings for update;
  update private.billing_settings set addon_monthly_cap = p_cap, updated_at = clock_timestamp();
  perform private.record_platform_action(staff_role, null, 'platform.addon_cap_set',
    'billing_settings', null, p_reason_code, p_justification,
    jsonb_build_object('addon_monthly_cap', previous),
    jsonb_build_object('addon_monthly_cap', p_cap));
  return p_cap;
end;
$$;

-- Purchases waiting for approval or invoicing, newest first.
create function public.platform_addon_purchases(p_include_invoiced boolean default false)
returns table(
  purchase_id uuid, organization_id uuid, organization_name text, addon_key text,
  title text, metric text, quantity bigint, price_kurus bigint, status text,
  period_start timestamptz, period_end timestamptz, created_at timestamptz,
  invoiced_at timestamptz
) language plpgsql stable security definer set search_path = '' as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
begin
  return query
  select a.id, a.organization_id, o.name, a.addon_key, a.title, a.metric, a.quantity,
    a.price_kurus, a.status, a.period_start, a.period_end, a.created_at, a.invoiced_at
  from public.billing_addon_purchases a
  join public.organizations o on o.id = a.organization_id
  where a.status <> 'rejected' and (p_include_invoiced or a.invoiced_at is null)
  order by (a.status = 'pending') desc, a.created_at desc
  limit 300;
end;
$$;

create function public.platform_decide_addon_purchase(
  p_purchase_id uuid, p_decision text, p_reason_code text, p_justification text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
  target public.billing_addon_purchases;
  new_status text;
begin
  if p_decision is null or p_decision not in ('approve', 'reject') then
    raise exception 'platform_decision_invalid' using errcode = '22023';
  end if;
  select * into target from public.billing_addon_purchases where id = p_purchase_id for update;
  if not found or target.status <> 'pending' then
    raise exception 'platform_purchase_not_pending' using errcode = '22023';
  end if;
  new_status := case when p_decision = 'approve' then 'active' else 'rejected' end;
  update public.billing_addon_purchases set status = new_status, decided_at = clock_timestamp()
  where id = p_purchase_id;
  perform private.record_platform_action(staff_role, target.organization_id,
    'platform.addon_decided', 'billing_addon_purchase', p_purchase_id, p_reason_code,
    p_justification, jsonb_build_object('status', 'pending'),
    jsonb_build_object('status', new_status, 'addon_key', target.addon_key));
  return new_status;
end;
$$;

create function public.platform_mark_addon_invoiced(
  p_purchase_id uuid, p_reason_code text, p_justification text
) returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
  target public.billing_addon_purchases;
  stamp timestamptz := clock_timestamp();
begin
  select * into target from public.billing_addon_purchases where id = p_purchase_id for update;
  if not found or target.status <> 'active' or target.invoiced_at is not null then
    raise exception 'platform_purchase_not_invoiceable' using errcode = '22023';
  end if;
  update public.billing_addon_purchases set invoiced_at = stamp where id = p_purchase_id;
  perform private.record_platform_action(staff_role, target.organization_id,
    'platform.addon_invoiced', 'billing_addon_purchase', p_purchase_id, p_reason_code,
    p_justification, null,
    jsonb_build_object('addon_key', target.addon_key, 'price_kurus', target.price_kurus));
  return stamp;
end;
$$;

-- One customer's locked price, the plan's current price and add-ons.
create function public.platform_organization_billing(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  staff_role text := private.require_platform_role(
    array['platform_admin', 'platform_support', 'platform_billing']);
  sub public.billing_subscriptions;
begin
  select * into sub from public.billing_subscriptions where organization_id = p_organization_id;
  if not found then raise exception 'platform_organization_not_found' using errcode = '22023'; end if;
  return jsonb_build_object(
    'locked', (select jsonb_build_object('monthly_kurus', pr.monthly_kurus,
      'annual_kurus', pr.annual_kurus, 'since', pr.created_at)
      from private.plan_prices pr where pr.id = sub.plan_price_id),
    'current', (select jsonb_build_object('monthly_kurus', pr.monthly_kurus,
      'annual_kurus', pr.annual_kurus, 'since', pr.created_at)
      from private.plan_prices pr where pr.plan_id = sub.plan_id and pr.superseded_at is null),
    'addons', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'title', a.title, 'metric', a.metric, 'quantity', a.quantity,
        'price_kurus', a.price_kurus, 'status', a.status, 'period_start', a.period_start,
        'period_end', a.period_end, 'invoiced_at', a.invoiced_at, 'created_at', a.created_at
      ) order by a.created_at desc)
      from public.billing_addon_purchases a
      where a.organization_id = p_organization_id
        and a.created_at > clock_timestamp() - interval '180 days'
    ), '[]'::jsonb)
  );
end;
$$;

-- Grants --------------------------------------------------------------------

revoke all on function private.is_feature_list(jsonb) from public, anon, authenticated, service_role;
revoke all on function private.reject_plan_price_mutation() from public, anon, authenticated, service_role;
revoke all on function private.current_plan_price(text) from public, anon, authenticated, service_role;
revoke all on function private.plan_limits(text) from public, anon, authenticated, service_role;

-- Anon runs no function (schema contract); the pricing page reads the
-- catalog on the server with the service role.
revoke all on function public.public_plan_catalog() from public, anon;
grant execute on function public.public_plan_catalog() to authenticated, service_role;

revoke all on function public.billing_plan_summary(uuid) from public, anon;
grant execute on function public.billing_plan_summary(uuid) to authenticated;
revoke all on function public.purchase_addon(uuid, text, bigint) from public, anon;
grant execute on function public.purchase_addon(uuid, text, bigint) to authenticated;

revoke all on function public.platform_plan_catalog() from public, anon, service_role;
revoke all on function public.platform_save_plan(text, text, text, text, jsonb, text, boolean, integer, integer, boolean, text, text)
  from public, anon, service_role;
revoke all on function public.platform_set_plan_price(text, bigint, bigint, text, text) from public, anon, service_role;
revoke all on function public.platform_set_plan_limits(text, jsonb, text, text) from public, anon, service_role;
revoke all on function public.platform_addons() from public, anon, service_role;
revoke all on function public.platform_save_addon(text, text, text, text, bigint, bigint, boolean, integer, text, text)
  from public, anon, service_role;
revoke all on function public.platform_set_addon_cap(integer, text, text) from public, anon, service_role;
revoke all on function public.platform_addon_purchases(boolean) from public, anon, service_role;
revoke all on function public.platform_decide_addon_purchase(uuid, text, text, text) from public, anon, service_role;
revoke all on function public.platform_mark_addon_invoiced(uuid, text, text) from public, anon, service_role;
revoke all on function public.platform_organization_billing(uuid) from public, anon, service_role;

grant execute on function public.platform_plan_catalog() to authenticated;
grant execute on function public.platform_save_plan(text, text, text, text, jsonb, text, boolean, integer, integer, boolean, text, text)
  to authenticated;
grant execute on function public.platform_set_plan_price(text, bigint, bigint, text, text) to authenticated;
grant execute on function public.platform_set_plan_limits(text, jsonb, text, text) to authenticated;
grant execute on function public.platform_addons() to authenticated;
grant execute on function public.platform_save_addon(text, text, text, text, bigint, bigint, boolean, integer, text, text)
  to authenticated;
grant execute on function public.platform_set_addon_cap(integer, text, text) to authenticated;
grant execute on function public.platform_addon_purchases(boolean) to authenticated;
grant execute on function public.platform_decide_addon_purchase(uuid, text, text, text) to authenticated;
grant execute on function public.platform_mark_addon_invoiced(uuid, text, text) to authenticated;
grant execute on function public.platform_organization_billing(uuid) to authenticated;
