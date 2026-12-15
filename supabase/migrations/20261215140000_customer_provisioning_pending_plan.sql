-- Customer provisioning and the "plan pending" state.
--
-- Cael has no free plan. Until now every new organization got the unlimited
-- internal plan in status 'active', so a workspace worked without any plan
-- or invoice. From here on:
--   * Cael staff open a customer: organization + an owner invitation.
--   * A new organization's subscription starts 'pending'. The panel, setup
--     and preview work; live widget replies do not (a visitor message goes to
--     the inbox for a person, as with a paused subscription).
--   * Staff assign a plan and activate it; only then the agent answers live.
-- Existing organizations keep their status.

-- 1. 'pending' is a subscription status ------------------------------------
alter table public.billing_subscriptions
  drop constraint billing_subscriptions_status_check;
alter table public.billing_subscriptions
  add constraint billing_subscriptions_status_check
  check (status in ('pending','active','grace','paused','cancelled')) not valid;
alter table public.billing_subscriptions
  validate constraint billing_subscriptions_status_check;

-- 2. An owner can be invited (only by Cael staff) ----------------------------
-- create_organization_invitation still refuses 'owner' for tenant users.
alter table public.organization_invitations
  drop constraint organization_invitations_role_check;
alter table public.organization_invitations
  add constraint organization_invitations_role_check
  check (role in ('owner','admin','editor','sales','viewer')) not valid;
alter table public.organization_invitations
  validate constraint organization_invitations_role_check;

-- 3. New organizations start pending ------------------------------------------
create or replace function private.create_default_subscription()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.billing_subscriptions(
    organization_id, plan_id, status, billing_mode, current_period_start, current_period_end
  ) values (
    new.id, 'manual_default', 'pending', 'manual_invoice',
    date_trunc('month', now()), date_trunc('month', now()) + interval '1 month'
  );
  return new;
end;
$$;

-- 4. Pending blocks live replies only ---------------------------------------
-- Same contract as P3.3. A pending subscription refuses a metered 'message'
-- (a live widget visitor message): widget_post_message_metered then hands the
-- conversation to a person. Setup (sites, agents, sources, seats) stays open.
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
  if p_enforce and p_quantity > 0 and (
    target_subscription.status in ('paused','cancelled')
    or (target_subscription.status = 'pending' and p_metric = 'message')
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
  if p_metric not in ('agent','site','message','ingestion','storage','seat','connector','llm_cost_micros')
    or p_quantity is null or p_quantity <= 0 then
    raise exception 'usage_invalid' using errcode = '22023';
  end if;
  select * into target_subscription from public.billing_subscriptions
  where organization_id = p_organization_id;
  if not found then
    raise exception 'billing_subscription_missing' using errcode = 'P0001';
  end if;
  if target_subscription.status in ('paused','cancelled')
    or (target_subscription.status = 'pending' and p_metric = 'message') then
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

-- 5. Staff open a customer ------------------------------------------------------
-- Creates the organization (its subscription starts pending through the
-- trigger) and an owner invitation. The panel sends the invite e-mail with
-- the service role; the e-mail address is not written to the action log.
create function public.platform_create_customer(
  p_name text,
  p_slug text,
  p_owner_email text,
  p_reason_code text,
  p_justification text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
  clean_name text := btrim(coalesce(p_name, ''));
  clean_slug text := lower(btrim(coalesce(p_slug, '')));
  clean_email text := lower(btrim(coalesce(p_owner_email, '')));
  org public.organizations;
  invitation public.organization_invitations;
begin
  if char_length(clean_name) not between 2 and 120 then
    raise exception 'platform_customer_name_invalid' using errcode = '22023';
  end if;
  if char_length(clean_slug) not between 2 and 60
    or clean_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'platform_customer_slug_invalid' using errcode = '22023';
  end if;
  if char_length(clean_email) > 254 or clean_email !~ '^[^@[:space:]]+@[^@[:space:]]+$' then
    raise exception 'platform_customer_email_invalid' using errcode = '22023';
  end if;
  if exists (select 1 from public.organizations where slug = clean_slug) then
    raise exception 'platform_customer_slug_taken' using errcode = '23505';
  end if;

  insert into public.organizations (name, public_name, slug)
  values (clean_name, clean_name, clean_slug)
  returning * into org;

  insert into public.organization_invitations (organization_id, email, role, invited_by, expires_at)
  values (org.id, clean_email, 'owner', (select auth.uid()), now() + interval '7 days')
  returning * into invitation;

  perform private.record_platform_action(staff_role, org.id, 'platform.customer_created',
    'organization', org.id, p_reason_code, p_justification, null,
    jsonb_build_object('slug', org.slug, 'invitation_id', invitation.id,
      'subscription_status', 'pending'));

  return jsonb_build_object('organization_id', org.id, 'invitation_id', invitation.id);
end;
$$;

-- 6. Staff activate a pending subscription ----------------------------------
-- Assigns the plan (locking its current price) and opens live replies. The
-- billing period starts with the activation month.
create function public.platform_activate_subscription(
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
  target public.billing_subscriptions;
begin
  select * into target from public.billing_subscriptions
  where organization_id = p_organization_id for update;
  if target.organization_id is null then
    raise exception 'platform_organization_not_found' using errcode = '22023';
  end if;
  if target.status <> 'pending' then
    raise exception 'platform_subscription_not_pending' using errcode = '22023';
  end if;
  -- Validates the plan and the manual billing mode, locks the price, audits.
  perform public.change_subscription_plan(p_organization_id, p_plan_id, p_reason_code);
  update public.billing_subscriptions set
    status = 'active',
    current_period_start = date_trunc('month', now()),
    current_period_end = date_trunc('month', now()) + interval '1 month',
    version = version + 1, updated_at = clock_timestamp()
  where organization_id = p_organization_id
  returning * into target;
  perform private.record_platform_action(staff_role, p_organization_id,
    'platform.subscription_activated', 'billing_subscription', null, p_reason_code,
    p_justification, jsonb_build_object('status', 'pending'),
    jsonb_build_object('status', 'active', 'plan_id', p_plan_id, 'version', target.version));
  return target.version;
end;
$$;

revoke all on function public.platform_create_customer(text, text, text, text, text)
  from public, anon, authenticated, service_role;
revoke all on function public.platform_activate_subscription(uuid, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.platform_create_customer(text, text, text, text, text) to authenticated;
grant execute on function public.platform_activate_subscription(uuid, text, text, text) to authenticated;
