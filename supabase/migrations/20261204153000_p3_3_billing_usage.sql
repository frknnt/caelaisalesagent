-- P3.3: provider-neutral plans, entitlements, subscriptions and usage.
-- Manual invoice mode is the safe default. No price or payment outcome is
-- inferred here; an authoritative billing operator/provider owns those facts.
--
-- Metric kinds:
--   stock (agent, site, seat, connector, storage): cumulative across periods,
--     released by a negative ledger row when the metered row is deleted.
--   flow (message, ingestion, llm_cost_micros): counted per billing period.
-- A refused consumption is returned as an outcome, never hidden in a rolled
-- back exception, so callers decide and the hard-limit alert stays durable.

create table public.billing_plans (
  id text primary key check (id ~ '^[a-z][a-z0-9_-]{1,39}$'),
  name text not null check (char_length(name) between 2 and 80),
  billing_mode text not null default 'manual_invoice'
    check (billing_mode in ('manual_invoice', 'provider')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.plan_entitlements (
  plan_id text not null references public.billing_plans(id) on delete restrict,
  metric text not null check (metric in (
    'agent','site','message','ingestion','storage','seat','connector','llm_cost_micros'
  )),
  soft_limit bigint check (soft_limit is null or soft_limit >= 0),
  hard_limit bigint check (hard_limit is null or hard_limit >= 0),
  grace_amount bigint not null default 0 check (grace_amount >= 0),
  primary key (plan_id, metric),
  check (soft_limit is null or hard_limit is null or soft_limit <= hard_limit)
);

create table public.billing_subscriptions (
  organization_id uuid primary key references public.organizations(id) on delete restrict,
  plan_id text not null references public.billing_plans(id) on delete restrict,
  status text not null default 'active'
    check (status in ('active','grace','paused','cancelled')),
  billing_mode text not null default 'manual_invoice'
    check (billing_mode in ('manual_invoice', 'provider')),
  current_period_start timestamptz not null,
  current_period_end timestamptz not null,
  provider text check (provider is null or provider ~ '^[a-z][a-z0-9_.-]{1,39}$'),
  provider_customer_ref text check (provider_customer_ref is null or char_length(provider_customer_ref) between 4 and 200),
  provider_subscription_ref text check (provider_subscription_ref is null or char_length(provider_subscription_ref) between 4 and 200),
  last_event_sequence bigint not null default 0 check (last_event_sequence >= 0),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  check (current_period_end > current_period_start),
  check (
    (billing_mode = 'manual_invoice' and provider is null and provider_customer_ref is null and provider_subscription_ref is null)
    or billing_mode = 'provider'
  )
);
create index billing_subscriptions_plan_idx on public.billing_subscriptions(plan_id);

create table public.entitlement_overrides (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  metric text not null check (metric in (
    'agent','site','message','ingestion','storage','seat','connector','llm_cost_micros'
  )),
  soft_limit bigint check (soft_limit is null or soft_limit >= 0),
  hard_limit bigint check (hard_limit is null or hard_limit >= 0),
  grace_amount bigint check (grace_amount is null or grace_amount >= 0),
  reason_code text not null check (reason_code ~ '^[A-Z0-9_]{3,64}$'),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  check (expires_at is null or expires_at > created_at),
  check (soft_limit is null or hard_limit is null or soft_limit <= hard_limit)
);
create unique index entitlement_overrides_one_active_idx
  on public.entitlement_overrides(organization_id, metric)
  where revoked_at is null;

create table public.usage_ledger (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  metric text not null check (metric in (
    'agent','site','message','ingestion','storage','seat','connector','llm_cost_micros'
  )),
  quantity bigint not null check (quantity <> 0),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 200),
  source text not null check (source in (
    'agent','site','message','ingestion','storage','seat','connector','llm_metric','adjustment'
  )),
  source_id text not null check (char_length(source_id) between 1 and 200),
  period_start timestamptz not null,
  period_end timestamptz not null,
  occurred_at timestamptz not null default clock_timestamp(),
  recorded_at timestamptz not null default clock_timestamp(),
  unique (organization_id, idempotency_key),
  check (period_end > period_start),
  -- Only stock metrics can be released; flow usage is never negative.
  check (quantity > 0 or metric in ('agent','site','storage','seat','connector'))
);
create index usage_ledger_tenant_metric_period_idx
  on public.usage_ledger(organization_id, metric, period_start, occurred_at);
create index usage_ledger_metric_occurred_idx
  on public.usage_ledger(metric, occurred_at);

create table public.usage_alerts (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  metric text not null check (metric in (
    'agent','site','message','ingestion','storage','seat','connector','llm_cost_micros'
  )),
  kind text not null check (kind in ('soft_limit','hard_limit')),
  period_start timestamptz not null,
  used bigint not null,
  threshold bigint not null check (threshold >= 0),
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  unique (organization_id, metric, kind, period_start)
);

create table public.billing_webhook_events (
  id bigint generated always as identity primary key,
  provider text not null check (provider ~ '^[a-z][a-z0-9_.-]{1,39}$'),
  event_id text not null check (char_length(event_id) between 4 and 200),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  event_sequence bigint not null check (event_sequence > 0),
  event_type text not null check (event_type in (
    'subscription_updated','subscription_paused','subscription_cancelled'
  )),
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  outcome text not null check (outcome in ('applied','duplicate','out_of_order')),
  occurred_at timestamptz not null,
  received_at timestamptz not null default clock_timestamp(),
  unique (provider, event_id)
);
create index billing_webhook_events_tenant_sequence_idx
  on public.billing_webhook_events(organization_id, event_sequence desc);

insert into public.billing_plans(id, name, billing_mode)
values ('manual_default', 'Manual invoice', 'manual_invoice');

insert into public.plan_entitlements(plan_id, metric, soft_limit, hard_limit, grace_amount)
select 'manual_default', metric, null, null, 0
from unnest(array[
  'agent','site','message','ingestion','storage','seat','connector','llm_cost_micros'
]::text[]) as metric;

insert into public.billing_subscriptions(
  organization_id, plan_id, status, billing_mode, current_period_start, current_period_end
)
select id, 'manual_default', 'active', 'manual_invoice',
  date_trunc('month', now()), date_trunc('month', now()) + interval '1 month'
from public.organizations
on conflict (organization_id) do nothing;

create function private.create_default_subscription()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.billing_subscriptions(
    organization_id, plan_id, status, billing_mode, current_period_start, current_period_end
  ) values (
    new.id, 'manual_default', 'active', 'manual_invoice',
    date_trunc('month', now()), date_trunc('month', now()) + interval '1 month'
  );
  return new;
end;
$$;
create trigger billing_default_subscription_after_organization
after insert on public.organizations for each row
execute function private.create_default_subscription();

create function private.reject_usage_ledger_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'usage_ledger_append_only' using errcode = '55000';
end;
$$;
create trigger usage_ledger_no_update_or_delete
before update or delete on public.usage_ledger for each row
execute function private.reject_usage_ledger_mutation();

create function private.is_stock_metric(p_metric text)
returns boolean language sql immutable set search_path = '' as $$
  select p_metric in ('agent','site','storage','seat','connector');
$$;

-- Stock usage is the running total; flow usage is the period total.
create function private.metric_usage(
  p_organization_id uuid, p_metric text, p_period_start timestamptz
) returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum(l.quantity), 0)::bigint
  from public.usage_ledger l
  where l.organization_id = p_organization_id and l.metric = p_metric
    and (private.is_stock_metric(p_metric) or l.period_start = p_period_start);
$$;

-- Plan limits with the active, unexpired admin override applied per field.
create function private.effective_entitlement(
  p_organization_id uuid, p_plan_id text, p_metric text, p_at timestamptz
) returns table(soft_limit bigint, hard_limit bigint, grace_amount bigint, overridden boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce(o.soft_limit, e.soft_limit),
    coalesce(o.hard_limit, e.hard_limit),
    coalesce(o.grace_amount, e.grace_amount, 0),
    o.id is not null
  from public.plan_entitlements e
  left join public.entitlement_overrides o
    on o.organization_id = p_organization_id and o.metric = p_metric
    and o.revoked_at is null and (o.expires_at is null or o.expires_at > p_at)
  where e.plan_id = p_plan_id and e.metric = p_metric;
$$;

create function private.record_usage_alert(
  p_organization_id uuid, p_metric text, p_kind text,
  p_period_start timestamptz, p_used bigint, p_threshold bigint
) returns void language sql security definer set search_path = '' as $$
  insert into public.usage_alerts(organization_id, metric, kind, period_start, used, threshold)
  values (p_organization_id, p_metric, p_kind, p_period_start, p_used, p_threshold)
  on conflict (organization_id, metric, kind, period_start) do nothing;
$$;

-- Outcomes: consumed | duplicate | rejected (over hard limit + grace) |
-- inactive (paused/cancelled). A rejection writes the hard-limit alert and
-- returns normally, so the alert survives unless the caller itself aborts.
-- p_enforce = false measures without blocking (incurred LLM cost, human-handled
-- messages, stock releases).
create function private.consume_entitlement(
  p_organization_id uuid,
  p_metric text,
  p_quantity bigint,
  p_idempotency_key text,
  p_source text,
  p_source_id text,
  p_occurred_at timestamptz default clock_timestamp(),
  p_enforce boolean default true
) returns table(outcome text, used bigint, soft_limit bigint, hard_limit bigint)
language plpgsql security definer set search_path = '' as $$
declare
  target_subscription public.billing_subscriptions;
  existing public.usage_ledger;
  limits record;
  current_used bigint;
begin
  if p_metric not in ('agent','site','message','ingestion','storage','seat','connector','llm_cost_micros')
    or p_quantity is null or p_quantity = 0
    or (p_quantity < 0 and not private.is_stock_metric(p_metric))
    or p_idempotency_key is null or char_length(p_idempotency_key) not between 8 and 200
    or p_source not in ('agent','site','message','ingestion','storage','seat','connector','llm_metric','adjustment')
    or p_source_id is null or char_length(p_source_id) not between 1 and 200
  then
    raise exception 'usage_invalid' using errcode = '22023';
  end if;

  select * into existing from public.usage_ledger
  where organization_id = p_organization_id and idempotency_key = p_idempotency_key;
  if found then
    if existing.metric <> p_metric or existing.quantity <> p_quantity
      or existing.source <> p_source or existing.source_id <> p_source_id then
      raise exception 'usage_idempotency_conflict' using errcode = '40001';
    end if;
    return query select 'duplicate'::text,
      private.metric_usage(p_organization_id, p_metric, existing.period_start),
      null::bigint, null::bigint;
    return;
  end if;

  -- One row lock per tenant serializes concurrent reservations (quota race).
  select * into target_subscription from public.billing_subscriptions
  where organization_id = p_organization_id for update;
  if not found then
    raise exception 'billing_subscription_missing' using errcode = 'P0001';
  end if;
  if p_enforce and p_quantity > 0 and target_subscription.status in ('paused','cancelled') then
    return query select 'inactive'::text, null::bigint, null::bigint, null::bigint;
    return;
  end if;

  if p_occurred_at >= target_subscription.current_period_end then
    update public.billing_subscriptions set
      current_period_start = date_trunc('month', p_occurred_at),
      current_period_end = date_trunc('month', p_occurred_at) + interval '1 month',
      version = version + 1, updated_at = clock_timestamp()
    where organization_id = p_organization_id
    returning * into target_subscription;
  end if;

  select * into limits from private.effective_entitlement(
    p_organization_id, target_subscription.plan_id, p_metric, p_occurred_at);
  if not found then
    raise exception 'entitlement_missing' using errcode = 'P0001';
  end if;

  current_used := private.metric_usage(
    p_organization_id, p_metric, target_subscription.current_period_start);

  if p_enforce and p_quantity > 0 and limits.hard_limit is not null
    and current_used + p_quantity > limits.hard_limit + limits.grace_amount then
    perform private.record_usage_alert(p_organization_id, p_metric, 'hard_limit',
      target_subscription.current_period_start, current_used, limits.hard_limit);
    return query select 'rejected'::text, current_used, limits.soft_limit,
      limits.hard_limit + limits.grace_amount;
    return;
  end if;

  insert into public.usage_ledger(
    organization_id, metric, quantity, idempotency_key, source, source_id,
    period_start, period_end, occurred_at
  ) values (
    p_organization_id, p_metric, p_quantity, p_idempotency_key, p_source, p_source_id,
    target_subscription.current_period_start, target_subscription.current_period_end, p_occurred_at
  );
  current_used := current_used + p_quantity;

  if p_quantity > 0 and limits.soft_limit is not null and current_used >= limits.soft_limit then
    perform private.record_usage_alert(p_organization_id, p_metric, 'soft_limit',
      target_subscription.current_period_start, current_used, limits.soft_limit);
  end if;
  -- Reaching the hard limit is alerted in the committing transaction.
  if p_quantity > 0 and limits.hard_limit is not null and current_used >= limits.hard_limit then
    perform private.record_usage_alert(p_organization_id, p_metric, 'hard_limit',
      target_subscription.current_period_start, current_used, limits.hard_limit);
  end if;
  return query select 'consumed'::text, current_used, limits.soft_limit,
    case when limits.hard_limit is null then null else limits.hard_limit + limits.grace_amount end;
end;
$$;

-- Read-only pre-check for a costly action. A denial records the durable
-- hard-limit alert in this call's own transaction.
create function public.check_entitlement(
  p_organization_id uuid, p_metric text, p_quantity bigint default 1
) returns table(allowed boolean, used bigint, soft_limit bigint, hard_limit bigint)
language plpgsql security definer set search_path = '' as $$
declare
  target_subscription public.billing_subscriptions;
  limits record;
  current_used bigint;
  at_time timestamptz := clock_timestamp();
  period_start timestamptz;
begin
  if p_metric not in ('agent','site','message','ingestion','storage','seat','connector','llm_cost_micros')
    or p_quantity is null or p_quantity <= 0 then
    raise exception 'usage_invalid' using errcode = '22023';
  end if;
  select * into target_subscription from public.billing_subscriptions
  where organization_id = p_organization_id;
  if not found then
    raise exception 'billing_subscription_missing' using errcode = 'P0001';
  end if;
  if target_subscription.status in ('paused','cancelled') then
    return query select false, null::bigint, null::bigint, null::bigint;
    return;
  end if;
  period_start := case when at_time >= target_subscription.current_period_end
    then date_trunc('month', at_time) else target_subscription.current_period_start end;
  select * into limits from private.effective_entitlement(
    p_organization_id, target_subscription.plan_id, p_metric, at_time);
  if not found then
    raise exception 'entitlement_missing' using errcode = 'P0001';
  end if;
  current_used := private.metric_usage(p_organization_id, p_metric, period_start);
  if limits.hard_limit is not null
    and current_used + p_quantity > limits.hard_limit + limits.grace_amount then
    perform private.record_usage_alert(p_organization_id, p_metric, 'hard_limit',
      period_start, current_used, limits.hard_limit);
    return query select false, current_used, limits.soft_limit, limits.hard_limit + limits.grace_amount;
    return;
  end if;
  return query select true, current_used, limits.soft_limit,
    case when limits.hard_limit is null then null else limits.hard_limit + limits.grace_amount end;
end;
$$;

create function public.apply_billing_event(
  p_provider text, p_event_id text, p_organization_id uuid, p_event_sequence bigint,
  p_event_type text, p_plan_id text, p_status text,
  p_period_start timestamptz, p_period_end timestamptz,
  p_payload_hash text, p_occurred_at timestamptz
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  previous public.billing_webhook_events;
  target public.billing_subscriptions;
  desired_status text;
begin
  if p_provider !~ '^[a-z][a-z0-9_.-]{1,39}$'
    or char_length(p_event_id) not between 4 and 200
    or p_event_sequence <= 0
    or p_event_type not in ('subscription_updated','subscription_paused','subscription_cancelled')
    or p_payload_hash !~ '^[0-9a-f]{64}$'
    or p_period_end <= p_period_start
  then raise exception 'billing_event_invalid' using errcode='22023'; end if;

  select * into previous from public.billing_webhook_events
  where provider=p_provider and event_id=p_event_id;
  if found then
    if previous.payload_hash <> p_payload_hash or previous.organization_id <> p_organization_id then
      raise exception 'billing_event_idempotency_conflict' using errcode='40001';
    end if;
    return false;
  end if;

  select * into target from public.billing_subscriptions
  where organization_id=p_organization_id for update;
  if not found then raise exception 'billing_subscription_missing' using errcode='P0001'; end if;

  if p_event_sequence <= target.last_event_sequence then
    insert into public.billing_webhook_events(provider,event_id,organization_id,event_sequence,event_type,payload_hash,outcome,occurred_at)
    values(p_provider,p_event_id,p_organization_id,p_event_sequence,p_event_type,p_payload_hash,'out_of_order',p_occurred_at);
    return false;
  end if;

  desired_status := case p_event_type
    when 'subscription_paused' then 'paused'
    when 'subscription_cancelled' then 'cancelled'
    else p_status end;
  if desired_status is null or desired_status not in ('active','grace','paused','cancelled') then
    raise exception 'billing_event_invalid' using errcode='22023';
  end if;

  update public.billing_subscriptions set
    plan_id=p_plan_id, status=desired_status, billing_mode='provider', provider=p_provider,
    current_period_start=p_period_start, current_period_end=p_period_end,
    last_event_sequence=p_event_sequence, version=version+1, updated_at=clock_timestamp()
  where organization_id=p_organization_id;
  insert into public.billing_webhook_events(provider,event_id,organization_id,event_sequence,event_type,payload_hash,outcome,occurred_at)
  values(p_provider,p_event_id,p_organization_id,p_event_sequence,p_event_type,p_payload_hash,'applied',p_occurred_at);
  return true;
end;
$$;

-- Manual invoice plan change by an authorized billing operator. Existing usage
-- is kept; a lower plan only blocks the next over-limit action.
create function public.change_subscription_plan(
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
    version = version + 1, updated_at = clock_timestamp()
  where organization_id = p_organization_id returning * into target;
  insert into public.audit_events(organization_id, actor_type, action, entity_type, outcome, metadata)
  values (p_organization_id, 'system', 'billing.plan_changed', 'billing_subscription', 'success',
    jsonb_build_object('reason_code', p_reason_code, 'version', target.version));
  return target.version;
end;
$$;

create function public.set_entitlement_override(
  p_organization_id uuid, p_metric text, p_soft_limit bigint, p_hard_limit bigint,
  p_grace_amount bigint, p_reason_code text, p_expires_at timestamptz default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid := gen_random_uuid();
begin
  if p_metric not in ('agent','site','message','ingestion','storage','seat','connector','llm_cost_micros')
    or p_reason_code !~ '^[A-Z0-9_]{3,64}$'
    or (p_soft_limit is not null and p_soft_limit < 0)
    or (p_hard_limit is not null and p_hard_limit < 0)
    or (p_grace_amount is not null and p_grace_amount < 0)
    or (p_soft_limit is not null and p_hard_limit is not null and p_soft_limit > p_hard_limit)
  then raise exception 'entitlement_override_invalid' using errcode='22023'; end if;
  update public.entitlement_overrides set revoked_at=clock_timestamp()
  where organization_id=p_organization_id and metric=p_metric and revoked_at is null;
  insert into public.entitlement_overrides(id,organization_id,metric,soft_limit,hard_limit,grace_amount,reason_code,expires_at)
  values(new_id,p_organization_id,p_metric,p_soft_limit,p_hard_limit,p_grace_amount,p_reason_code,p_expires_at);
  return new_id;
end;
$$;

-- Current usage with effective limits for one tenant (dashboard source).
create function public.billing_usage_overview(p_organization_id uuid)
returns table(metric text, used bigint, soft_limit bigint, hard_limit bigint,
  grace_amount bigint, overridden boolean)
language sql stable security definer set search_path = '' as $$
  select m.metric,
    private.metric_usage(s.organization_id, m.metric, s.current_period_start),
    e.soft_limit, e.hard_limit, e.grace_amount, e.overridden
  from public.billing_subscriptions s
  cross join unnest(array[
    'agent','site','message','ingestion','storage','seat','connector','llm_cost_micros'
  ]::text[]) as m(metric)
  cross join lateral private.effective_entitlement(s.organization_id, s.plan_id, m.metric, now()) e
  where s.organization_id = p_organization_id;
$$;

-- Tenant cost reconciliation: authoritative sources against the usage ledger.
create function public.billing_cost_reconciliation(
  p_from timestamptz, p_to timestamptz, p_organization_id uuid default null
) returns table(organization_id uuid, metric text, source_total bigint,
  ledger_total bigint, delta bigint)
language sql stable security definer set search_path = '' as $$
  with source as (
    select m.organization_id, 'llm_cost_micros'::text as metric, sum(m.cost_micros)::bigint as total
    from public.llm_call_metrics m
    where not m.is_simulated and m.cost_micros > 0
      and m.occurred_at >= p_from and m.occurred_at < p_to
      and (p_organization_id is null or m.organization_id = p_organization_id)
    group by m.organization_id
    union all
    select msg.organization_id, 'message', count(*)::bigint
    from public.messages msg
    where msg.role = 'visitor' and msg.created_at >= p_from and msg.created_at < p_to
      and (p_organization_id is null or msg.organization_id = p_organization_id)
    group by msg.organization_id
  ), ledger as (
    select l.organization_id, l.metric, sum(l.quantity)::bigint as total
    from public.usage_ledger l
    where l.metric in ('llm_cost_micros','message')
      and l.occurred_at >= p_from and l.occurred_at < p_to
      and (p_organization_id is null or l.organization_id = p_organization_id)
    group by l.organization_id, l.metric
  )
  select coalesce(s.organization_id, l.organization_id), coalesce(s.metric, l.metric),
    coalesce(s.total, 0), coalesce(l.total, 0), coalesce(l.total, 0) - coalesce(s.total, 0)
  from source s full join ledger l
    on l.organization_id = s.organization_id and l.metric = s.metric;
$$;

-- Opening balance for databases upgraded with existing tenant data. Each row
-- uses the key its trigger would have used, so a later replay stays a no-op.
insert into public.usage_ledger(organization_id, metric, quantity, idempotency_key, source, source_id,
  period_start, period_end, occurred_at)
select src.organization_id, src.metric, src.quantity, src.idempotency_key, src.source, src.source_id,
  date_trunc('month', src.occurred_at), date_trunc('month', src.occurred_at) + interval '1 month',
  src.occurred_at
from (
  select organization_id, 'site' as metric, 1::bigint as quantity,
    'site:' || id || ':opening' as idempotency_key, 'site' as source, id::text as source_id, created_at as occurred_at
  from public.sites
  union all
  select organization_id, 'seat', 1, 'seat:' || organization_id || ':' || user_id || ':opening',
    'seat', organization_id || ':' || user_id, created_at
  from public.memberships
  union all
  select organization_id, 'agent', 1, 'agent:' || id || ':opening', 'agent', id::text, created_at
  from public.agents
  union all
  select organization_id, 'connector', 1, 'connector:' || id || ':opening', 'connector', id::text, created_at
  from public.connector_configs
  union all
  select organization_id, 'storage', byte_size, 'storage:' || id || ':opening', 'storage', id::text, created_at
  from public.documents where byte_size > 0
  union all
  select organization_id, 'ingestion', 1, 'ingestion:' || id, 'ingestion', id::text, created_at
  from public.ingestion_jobs
  union all
  select organization_id, 'message', 1,
    'message:' || conversation_id || ':' || coalesce(client_message_id::text, id::text),
    'message', conversation_id || ':' || coalesce(client_message_id::text, id::text), created_at
  from public.messages where role = 'visitor'
  union all
  select organization_id, 'llm_cost_micros', cost_micros, 'llm:' || id, 'llm_metric', id::text, occurred_at
  from public.llm_call_metrics where not is_simulated and cost_micros > 0
) as src;

create function private.bill_costly_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  metric_name text := tg_argv[0];
  source_name text := tg_argv[1];
  source_key text;
  usage_key text;
  amount bigint := 1;
  enforce boolean := true;
  occurred timestamptz := clock_timestamp();
  result record;
begin
  if tg_table_name = 'memberships' then
    source_key := new.organization_id::text || ':' || new.user_id::text;
  else
    source_key := new.id::text;
  end if;
  if tg_table_name = 'messages' then
    if new.role <> 'visitor' then return new; end if;
    source_key := new.conversation_id::text || ':' || coalesce(new.client_message_id::text, new.id::text);
    occurred := coalesce(new.created_at, occurred);
    -- A human-handled conversation incurs no model cost: measure, never block.
    enforce := not exists(select 1 from public.conversations c
      where c.id = new.conversation_id and c.handoff_state = 'human');
  elsif tg_table_name = 'documents' then
    amount := new.byte_size;
    if amount = 0 then return new; end if;
  end if;
  usage_key := source_name || ':' || source_key;
  if private.is_stock_metric(metric_name) then
    -- Each lifetime of a stock row is metered once; a re-added seat counts again.
    usage_key := usage_key || ':' || gen_random_uuid()::text;
  end if;
  select * into result from private.consume_entitlement(new.organization_id, metric_name, amount,
    usage_key, source_name, source_key, occurred, enforce);
  if result.outcome = 'rejected' then
    raise exception 'quota_exceeded' using errcode = 'P0001', detail = metric_name;
  elsif result.outcome = 'inactive' then
    raise exception 'entitlement_inactive' using errcode = 'P0001', detail = metric_name;
  end if;
  return new;
end;
$$;

create function private.release_stock_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  metric_name text := tg_argv[0];
  source_key text;
  amount bigint := 1;
begin
  if tg_table_name = 'memberships' then
    source_key := old.organization_id::text || ':' || old.user_id::text;
  else
    source_key := old.id::text;
  end if;
  if tg_table_name = 'documents' then
    amount := old.byte_size;
    if amount = 0 then return old; end if;
  end if;
  perform private.consume_entitlement(old.organization_id, metric_name, -amount,
    metric_name || ':' || source_key || ':release:' || gen_random_uuid()::text,
    metric_name, source_key, clock_timestamp(), false);
  return old;
end;
$$;

create trigger bill_site before insert on public.sites for each row execute function private.bill_costly_row('site','site');
create trigger bill_seat before insert on public.memberships for each row execute function private.bill_costly_row('seat','seat');
create trigger bill_agent before insert on public.agents for each row execute function private.bill_costly_row('agent','agent');
create trigger bill_message before insert on public.messages for each row execute function private.bill_costly_row('message','message');
create trigger bill_ingestion before insert on public.ingestion_jobs for each row execute function private.bill_costly_row('ingestion','ingestion');
create trigger bill_connector before insert on public.connector_configs for each row execute function private.bill_costly_row('connector','connector');
create trigger bill_storage before insert on public.documents for each row execute function private.bill_costly_row('storage','storage');

create trigger release_site after delete on public.sites for each row execute function private.release_stock_row('site');
create trigger release_seat after delete on public.memberships for each row execute function private.release_stock_row('seat');
create trigger release_agent after delete on public.agents for each row execute function private.release_stock_row('agent');
create trigger release_connector after delete on public.connector_configs for each row execute function private.release_stock_row('connector');
create trigger release_storage after delete on public.documents for each row execute function private.release_stock_row('storage');

-- Incurred model cost is always measured, even past a limit; the pre-call
-- budget check is what prevents new spend.
create function private.bill_llm_cost()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not new.is_simulated and new.cost_micros > 0 then
    perform private.consume_entitlement(new.organization_id,'llm_cost_micros',new.cost_micros,
      'llm:' || new.id::text,'llm_metric',new.id::text,new.occurred_at,false);
  end if;
  return new;
end;
$$;
create trigger bill_llm_metric after insert on public.llm_call_metrics
for each row execute function private.bill_llm_cost();

-- Widget entry point: a quota or inactive subscription never reaches the
-- visitor as a generic failure. The conversation moves to a human, the alert
-- is kept and the visitor's message is stored for that human without model
-- cost.
create function public.widget_post_message_metered(
  p_widget_session_id uuid,
  p_client_message_id uuid,
  p_body text
)
returns table (
  outcome text, retry_after integer, conversation_id uuid, message_id uuid,
  reply_id uuid, reply_status text, reply_body text, reply_citations jsonb,
  reply_handoff boolean
)
language plpgsql security definer set search_path = '' as $$
declare
  visitor public.visitor_identities;
  target public.conversations;
  refusal text;
begin
  begin
    return query select * from public.widget_post_message(
      p_widget_session_id, p_client_message_id, p_body);
    return;
  exception when sqlstate 'P0001' then
    if sqlerrm not in ('quota_exceeded', 'entitlement_inactive') then raise; end if;
    refusal := sqlerrm;
  end;

  visitor := private.session_visitor(p_widget_session_id);
  if visitor.id is null then
    return query select 'denied'::text, 0, null::uuid, null::uuid, null::uuid,
      null::text, null::text, null::jsonb, null::boolean;
    return;
  end if;
  if refusal = 'quota_exceeded' then
    perform public.check_entitlement(visitor.organization_id, 'message', 1);
  end if;

  select * into target from public.conversations as open_one
  where open_one.organization_id = visitor.organization_id
    and open_one.visitor_id = visitor.id and open_one.status = 'open'
  order by open_one.last_message_at desc limit 1 for update;
  if target.id is null then
    insert into public.conversations (organization_id, site_id, visitor_id)
    values (visitor.organization_id, visitor.site_id, visitor.id) returning * into target;
  end if;
  if target.handoff_state <> 'human' then
    update public.conversations
    set handoff_state = 'human', assigned_to = null,
        handoff_reason = case refusal when 'quota_exceeded' then 'quota_exceeded' else 'billing_inactive' end,
        handed_off_at = now(), sla_due_at = now() + interval '15 minutes',
        assignment_version = assignment_version + 1
    where id = target.id returning * into target;
    insert into public.audit_events (
      organization_id, site_id, actor_type, action, entity_type, entity_id, outcome, metadata
    ) values (target.organization_id, target.site_id, 'system',
      'conversation.handoff_requested', 'conversation', target.id, 'success',
      jsonb_build_object('reason_code', target.handoff_reason,
        'assignment_version', target.assignment_version));
    perform private.queue_inbox_email(target, 'handoff', now());
    perform private.queue_inbox_email(target, 'sla_reminder', target.sla_due_at);
  end if;

  return query
    select case when posted.outcome = 'human_active' then 'quota_handoff' else posted.outcome end,
      posted.retry_after, posted.conversation_id, posted.message_id, posted.reply_id,
      posted.reply_status, posted.reply_body, posted.reply_citations, posted.reply_handoff
    from public.widget_post_message(p_widget_session_id, p_client_message_id, p_body) as posted;
end;
$$;

alter table public.billing_plans enable row level security;
alter table public.plan_entitlements enable row level security;
alter table public.billing_subscriptions enable row level security;
alter table public.entitlement_overrides enable row level security;
alter table public.usage_ledger enable row level security;
alter table public.usage_alerts enable row level security;
alter table public.billing_webhook_events enable row level security;

create policy billing_plans_read on public.billing_plans for select to authenticated using (active);
create policy plan_entitlements_read on public.plan_entitlements for select to authenticated using (
  exists(select 1 from public.billing_subscriptions s where s.plan_id=plan_entitlements.plan_id
    and (select private.is_organization_member(s.organization_id)))
);
create policy billing_subscriptions_tenant_read on public.billing_subscriptions for select to authenticated
using ((select private.is_organization_member(organization_id)));
create policy entitlement_overrides_tenant_read on public.entitlement_overrides for select to authenticated
using ((select private.has_organization_role(organization_id,array['owner','admin'])));
create policy usage_ledger_tenant_read on public.usage_ledger for select to authenticated
using ((select private.is_organization_member(organization_id)));
create policy usage_alerts_tenant_read on public.usage_alerts for select to authenticated
using ((select private.is_organization_member(organization_id)));
create policy billing_webhook_events_tenant_read on public.billing_webhook_events for select to authenticated
using ((select private.has_organization_role(organization_id,array['owner','admin'])));

revoke all on table public.billing_plans, public.plan_entitlements, public.billing_subscriptions,
  public.entitlement_overrides, public.usage_ledger, public.usage_alerts,
  public.billing_webhook_events from public, anon, authenticated;
grant select on table public.billing_plans, public.plan_entitlements, public.billing_subscriptions,
  public.entitlement_overrides, public.usage_ledger, public.usage_alerts,
  public.billing_webhook_events to authenticated;
grant all on table public.billing_plans, public.plan_entitlements, public.billing_subscriptions,
  public.entitlement_overrides, public.usage_ledger, public.usage_alerts,
  public.billing_webhook_events to service_role;

revoke all on function private.is_stock_metric(text) from public, anon, authenticated;
revoke all on function private.metric_usage(uuid,text,timestamptz) from public, anon, authenticated;
revoke all on function private.effective_entitlement(uuid,text,text,timestamptz) from public, anon, authenticated;
revoke all on function private.record_usage_alert(uuid,text,text,timestamptz,bigint,bigint) from public, anon, authenticated;
revoke all on function private.consume_entitlement(uuid,text,bigint,text,text,text,timestamptz,boolean) from public, anon, authenticated;
revoke all on function private.create_default_subscription() from public, anon, authenticated;
revoke all on function private.bill_costly_row() from public, anon, authenticated;
revoke all on function private.release_stock_row() from public, anon, authenticated;
revoke all on function private.bill_llm_cost() from public, anon, authenticated;

revoke all on function public.check_entitlement(uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.check_entitlement(uuid,text,bigint) to service_role;
revoke all on function public.apply_billing_event(text,text,uuid,bigint,text,text,text,timestamptz,timestamptz,text,timestamptz) from public,anon,authenticated;
grant execute on function public.apply_billing_event(text,text,uuid,bigint,text,text,text,timestamptz,timestamptz,text,timestamptz) to service_role;
revoke all on function public.change_subscription_plan(uuid,text,text) from public,anon,authenticated;
grant execute on function public.change_subscription_plan(uuid,text,text) to service_role;
revoke all on function public.set_entitlement_override(uuid,text,bigint,bigint,bigint,text,timestamptz) from public,anon,authenticated;
grant execute on function public.set_entitlement_override(uuid,text,bigint,bigint,bigint,text,timestamptz) to service_role;
revoke all on function public.billing_usage_overview(uuid) from public,anon,authenticated;
grant execute on function public.billing_usage_overview(uuid) to service_role;
revoke all on function public.billing_cost_reconciliation(timestamptz,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.billing_cost_reconciliation(timestamptz,timestamptz,uuid) to service_role;
revoke all on function public.widget_post_message_metered(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.widget_post_message_metered(uuid,uuid,text) to service_role;
