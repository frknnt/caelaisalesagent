-- F08: reply credits and the model -> credit multiplier.
--
-- 1 credit = one assistant reply generated with the default model
-- (claude-haiku-5-5); a claude-sonnet-5-5 reply costs 10 credits. Background
-- extraction and scoring calls are included in the reply credit. Knowledge
-- processing is limited by training size, never by credits.
--
-- 'credits' is a flow metric (per billing period) enforced by the same locked
-- private.consume_entitlement path as every other metric. The multiplier
-- comes from public.model_credit_rates; a model without a valid rate is
-- refused (fail closed), never answered for free.
--
-- Existing plans get an unlimited credits row: nothing changes for current
-- customers until plan limits are assigned (audit item F06).

-- 1. 'credits' metric and 'reply' ledger source ------------------------------
alter table public.plan_entitlements drop constraint plan_entitlements_metric_check;
alter table public.plan_entitlements add constraint plan_entitlements_metric_check
  check (metric in ('agent','site','message','ingestion','storage','seat','connector',
    'llm_cost_micros','credits')) not valid;
alter table public.plan_entitlements validate constraint plan_entitlements_metric_check;

alter table public.entitlement_overrides drop constraint entitlement_overrides_metric_check;
alter table public.entitlement_overrides add constraint entitlement_overrides_metric_check
  check (metric in ('agent','site','message','ingestion','storage','seat','connector',
    'llm_cost_micros','credits')) not valid;
alter table public.entitlement_overrides validate constraint entitlement_overrides_metric_check;

alter table public.usage_ledger drop constraint usage_ledger_metric_check;
alter table public.usage_ledger add constraint usage_ledger_metric_check
  check (metric in ('agent','site','message','ingestion','storage','seat','connector',
    'llm_cost_micros','credits')) not valid;
alter table public.usage_ledger validate constraint usage_ledger_metric_check;

alter table public.usage_ledger drop constraint usage_ledger_source_check;
alter table public.usage_ledger add constraint usage_ledger_source_check
  check (source in ('agent','site','message','ingestion','storage','seat','connector',
    'llm_metric','adjustment','reply')) not valid;
alter table public.usage_ledger validate constraint usage_ledger_source_check;

alter table public.usage_alerts drop constraint usage_alerts_metric_check;
alter table public.usage_alerts add constraint usage_alerts_metric_check
  check (metric in ('agent','site','message','ingestion','storage','seat','connector',
    'llm_cost_micros','credits')) not valid;
alter table public.usage_alerts validate constraint usage_alerts_metric_check;

alter table private.billing_addons drop constraint billing_addons_metric_check;
alter table private.billing_addons add constraint billing_addons_metric_check
  check (metric in ('agent','site','message','ingestion','storage','seat','connector',
    'credits')) not valid;
alter table private.billing_addons validate constraint billing_addons_metric_check;

alter table public.billing_addon_purchases drop constraint billing_addon_purchases_metric_check;
alter table public.billing_addon_purchases add constraint billing_addon_purchases_metric_check
  check (metric in ('agent','site','message','ingestion','storage','seat','connector',
    'credits')) not valid;
alter table public.billing_addon_purchases validate constraint billing_addon_purchases_metric_check;

-- 2. Every plan has a credits row --------------------------------------------
-- Unlimited (null) keeps current behaviour; F06 assigns the package credits.
insert into public.plan_entitlements (plan_id, metric, soft_limit, hard_limit, grace_amount)
select id, 'credits', null, null, 0 from public.billing_plans
on conflict (plan_id, metric) do nothing;

-- A plan created later (platform_save_plan writes the eight older metrics)
-- gets an unlimited credits row with its 'message' row. AFTER ROW triggers run
-- at statement end, so a statement that copies a plan's rows including
-- credits keeps the copied value. A plan without a credits row refuses
-- replies (entitlement_missing): fail closed.
create function private.add_plan_credits_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.plan_entitlements (plan_id, metric, soft_limit, hard_limit, grace_amount)
  values (new.plan_id, 'credits', null, null, 0)
  on conflict (plan_id, metric) do nothing;
  return new;
end;
$$;
create trigger plan_entitlements_add_credits
after insert on public.plan_entitlements for each row
when (new.metric = 'message')
execute function private.add_plan_credits_entitlement();

-- Unpriced and off, like the other add-on definitions: Cael prices it.
insert into private.billing_addons (key, title, detail, metric, quantity, price_kurus, sort_order)
values ('credits', 'Ek kredi paketi', 'Bu dönem için 1.000 ek yanıt kredisi.', 'credits', 1000, 0, 5)
on conflict (key) do nothing;

-- 3. Model -> credit multiplier ------------------------------------------------
-- Reference data: valid_from/valid_to are its only timestamps, so the pgTAP
-- seed baseline keeps migration rows (the table is listed as untimed there).
create table public.model_credit_rates (
  id uuid primary key default gen_random_uuid(),
  model text not null check (model ~ '^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,99}$'),
  credits_per_reply integer not null check (credits_per_reply between 1 and 1000),
  valid_from timestamptz not null default clock_timestamp(),
  valid_to timestamptz,
  check (valid_to is null or valid_to > valid_from)
);
create unique index model_credit_rates_one_open_idx
  on public.model_credit_rates (model) where valid_to is null;
create index model_credit_rates_lookup_idx
  on public.model_credit_rates (model, valid_from desc);

-- The demo models are the local, non-LLM demo adapter (no network, no cost):
-- demo-1 (env default), demo-extractive-1 (test harness) and grounded-demo-v1
-- (published agent default). They are metered like the default model so the
-- credit path runs without a paid call.
insert into public.model_credit_rates (model, credits_per_reply, valid_from) values
  ('claude-haiku-5-5', 1, '2026-12-16T00:00:00Z'),
  ('claude-sonnet-5-5', 10, '2026-12-16T00:00:00Z'),
  ('demo-1', 1, '2026-12-16T00:00:00Z'),
  ('demo-extractive-1', 1, '2026-12-16T00:00:00Z'),
  ('grounded-demo-v1', 1, '2026-12-16T00:00:00Z');

alter table public.model_credit_rates enable row level security;
create policy model_credit_rates_read on public.model_credit_rates
  for select to authenticated using (true);
revoke all on table public.model_credit_rates from public, anon, authenticated;
grant select on table public.model_credit_rates to authenticated;
grant all on table public.model_credit_rates to service_role;

create function private.model_credit_rate(p_model text, p_at timestamptz)
returns integer language sql stable security definer set search_path = '' as $$
  select r.credits_per_reply from public.model_credit_rates r
  where r.model = p_model and r.valid_from <= p_at
    and (r.valid_to is null or r.valid_to > p_at)
  order by r.valid_from desc
  limit 1;
$$;

-- Staff set or retire (p_credits null) a model's multiplier. The open rate is
-- closed now; history is kept.
create function public.platform_set_model_credit_rate(
  p_model text, p_credits integer, p_reason_code text, p_justification text
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
  clean_model text := btrim(coalesce(p_model, ''));
  previous integer;
  at_time timestamptz := clock_timestamp();
begin
  if clean_model !~ '^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,99}$'
    or (p_credits is not null and p_credits not between 1 and 1000) then
    raise exception 'platform_model_rate_invalid' using errcode = '22023';
  end if;
  update public.model_credit_rates set valid_to = at_time
  where model = clean_model and valid_to is null
  returning credits_per_reply into previous;
  if p_credits is not null then
    insert into public.model_credit_rates (model, credits_per_reply, valid_from)
    values (clean_model, p_credits, at_time);
  end if;
  perform private.record_platform_action(staff_role, null, 'platform.model_credit_rate_set',
    'model_credit_rate', null, p_reason_code, p_justification,
    jsonb_build_object('model', clean_model, 'credits_per_reply', previous),
    jsonb_build_object('model', clean_model, 'credits_per_reply', p_credits));
  return p_credits;
end;
$$;

-- 4. Entitlement functions know 'credits' --------------------------------------
-- Same contract as 20261215140000; credits added, and a pending subscription
-- refuses credits as it refuses live messages.
create or replace function private.consume_entitlement(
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
  if p_metric not in ('agent','site','message','ingestion','storage','seat','connector','llm_cost_micros','credits')
    or p_quantity is null or p_quantity = 0
    or (p_quantity < 0 and not private.is_stock_metric(p_metric))
    or p_idempotency_key is null or char_length(p_idempotency_key) not between 8 and 200
    or p_source not in ('agent','site','message','ingestion','storage','seat','connector','llm_metric','adjustment','reply')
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
  if p_enforce and p_quantity > 0 and (
    target_subscription.status in ('paused','cancelled')
    or (target_subscription.status = 'pending' and p_metric in ('message','credits'))
  ) then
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

create or replace function public.check_entitlement(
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
  if p_metric not in ('agent','site','message','ingestion','storage','seat','connector','llm_cost_micros','credits')
    or p_quantity is null or p_quantity <= 0 then
    raise exception 'usage_invalid' using errcode = '22023';
  end if;
  select * into target_subscription from public.billing_subscriptions
  where organization_id = p_organization_id;
  if not found then
    raise exception 'billing_subscription_missing' using errcode = 'P0001';
  end if;
  if target_subscription.status in ('paused','cancelled')
    or (target_subscription.status = 'pending' and p_metric in ('message','credits')) then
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

create or replace function public.set_entitlement_override(
  p_organization_id uuid, p_metric text, p_soft_limit bigint, p_hard_limit bigint,
  p_grace_amount bigint, p_reason_code text, p_expires_at timestamptz default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid := gen_random_uuid();
begin
  if p_metric not in ('agent','site','message','ingestion','storage','seat','connector','llm_cost_micros','credits')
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

create or replace function public.billing_usage_overview(p_organization_id uuid)
returns table(metric text, used bigint, soft_limit bigint, hard_limit bigint,
  grace_amount bigint, overridden boolean)
language sql stable security definer set search_path = '' as $$
  select m.metric,
    private.metric_usage(s.organization_id, m.metric, s.current_period_start),
    e.soft_limit, e.hard_limit, e.grace_amount, e.overridden
  from public.billing_subscriptions s
  cross join unnest(array[
    'agent','site','message','ingestion','storage','seat','connector','llm_cost_micros','credits'
  ]::text[]) as m(metric)
  cross join lateral private.effective_entitlement(s.organization_id, s.plan_id, m.metric, now()) e
  where s.organization_id = p_organization_id;
$$;

-- 5. Reply credit gate and charge ----------------------------------------------
-- Before the model is called: may this tenant afford one reply of p_model?
-- reason: ok | unknown_model | insufficient | inactive.
create function public.reply_credit_check(p_organization_id uuid, p_model text)
returns table(allowed boolean, reason text, credits integer, used bigint, hard_limit bigint)
language plpgsql security definer set search_path = '' as $$
declare
  rate integer := private.model_credit_rate(p_model, clock_timestamp());
  verdict record;
begin
  if rate is null then
    return query select false, 'unknown_model'::text, null::integer, null::bigint, null::bigint;
    return;
  end if;
  select * into verdict from public.check_entitlement(p_organization_id, 'credits', rate);
  return query select verdict.allowed,
    case when verdict.allowed then 'ok' when verdict.used is null then 'inactive' else 'insufficient' end,
    rate, verdict.used, verdict.hard_limit;
end;
$$;

-- After an accepted reply: charge its model's credits once (keyed by reply).
-- The tenant comes from the reply row, never from the caller. outcome:
-- consumed | duplicate | rejected | inactive | unknown_model | not_found.
create function public.consume_reply_credits(p_reply_id uuid, p_model text)
returns table(outcome text, credits integer, used bigint, hard_limit bigint)
language plpgsql security definer set search_path = '' as $$
declare
  reply public.messages;
  rate integer;
  result record;
begin
  select * into reply from public.messages m
  where m.id = p_reply_id and m.role = 'assistant' and m.sender_type = 'bot';
  if not found then
    return query select 'not_found'::text, null::integer, null::bigint, null::bigint;
    return;
  end if;
  rate := private.model_credit_rate(p_model, clock_timestamp());
  if rate is null then
    return query select 'unknown_model'::text, null::integer, null::bigint, null::bigint;
    return;
  end if;
  select * into result from private.consume_entitlement(reply.organization_id, 'credits', rate,
    'credits:reply:' || reply.id::text, 'reply', reply.id::text, clock_timestamp(), true);
  return query select result.outcome, rate, result.used, result.hard_limit;
end;
$$;

revoke all on function private.add_plan_credits_entitlement() from public, anon, authenticated;
revoke all on function private.model_credit_rate(text, timestamptz) from public, anon, authenticated;
revoke all on function public.platform_set_model_credit_rate(text, integer, text, text) from public, anon;
grant execute on function public.platform_set_model_credit_rate(text, integer, text, text) to authenticated;
revoke all on function public.reply_credit_check(uuid, text) from public, anon, authenticated;
grant execute on function public.reply_credit_check(uuid, text) to service_role;
revoke all on function public.consume_reply_credits(uuid, text) from public, anon, authenticated;
grant execute on function public.consume_reply_credits(uuid, text) to service_role;
