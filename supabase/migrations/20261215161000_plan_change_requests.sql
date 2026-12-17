-- Customers ask for a plan; Cael staff assign it.
--
-- There is no self-service plan purchase: an owner or admin picks a published
-- plan and sends a request, staff approve (which assigns the plan, or
-- activates a pending account on it) or decline. A tenant holds at most one
-- open request; a new one withdraws the previous. Every step is audited.

create table public.plan_change_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  plan_id text not null references public.billing_plans (id) on delete restrict,
  -- The names the customer saw when asking, kept for the record.
  plan_name text not null check (char_length(plan_name) between 2 and 80),
  current_plan_id text not null,
  note text check (note is null or char_length(note) between 1 and 500),
  status text not null default 'open'
    check (status in ('open', 'approved', 'declined', 'withdrawn')),
  requested_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  check ((status = 'open') = (decided_at is null))
);
create unique index plan_change_requests_one_open_idx
  on public.plan_change_requests (organization_id) where status = 'open';
create index plan_change_requests_tenant_idx
  on public.plan_change_requests (organization_id, created_at desc);

alter table public.plan_change_requests enable row level security;
create policy plan_change_requests_tenant_read on public.plan_change_requests
  for select to authenticated
  using ((select private.has_organization_role(organization_id, array['owner', 'admin'])));

revoke all on public.plan_change_requests from public, anon, authenticated;
grant select on public.plan_change_requests to authenticated;
grant select, insert, update on public.plan_change_requests to service_role;

-- Customer: ask for a published plan.
create function public.request_plan_change(
  p_organization_id uuid, p_plan_id text, p_note text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  sub public.billing_subscriptions;
  target public.billing_plans;
  clean_note text := nullif(btrim(coalesce(p_note, '')), '');
  new_id uuid;
begin
  if not private.has_organization_role(p_organization_id, array['owner', 'admin']) then
    raise exception 'billing_access_denied' using errcode = '42501';
  end if;
  if clean_note is not null and char_length(clean_note) > 500 then
    raise exception 'plan_request_note_too_long' using errcode = '22023';
  end if;
  select * into target from public.billing_plans
  where id = p_plan_id and active and visibility = 'public'
    and exists (select 1 from private.plan_catalog c where c.plan_id = p_plan_id)
    and exists (select 1 from private.plan_prices pr
      where pr.plan_id = p_plan_id and pr.superseded_at is null);
  if not found then
    raise exception 'plan_not_available' using errcode = '22023';
  end if;
  select * into sub from public.billing_subscriptions
  where organization_id = p_organization_id for update;
  if not found then
    raise exception 'billing_subscription_missing' using errcode = 'P0001';
  end if;
  if sub.status <> 'pending' and sub.plan_id = p_plan_id then
    raise exception 'plan_unchanged' using errcode = '22023';
  end if;
  update public.plan_change_requests set status = 'withdrawn', decided_at = clock_timestamp()
  where organization_id = p_organization_id and status = 'open';
  insert into public.plan_change_requests (
    organization_id, plan_id, plan_name, current_plan_id, note, requested_by
  ) values (
    p_organization_id, target.id, target.name, sub.plan_id, clean_note, (select auth.uid())
  ) returning id into new_id;
  insert into public.audit_events (
    organization_id, actor_type, actor_user_id, action, entity_type, entity_id, outcome, metadata
  ) values (
    p_organization_id, 'user', (select auth.uid()), 'billing.plan_change_requested',
    'plan_change_request', new_id, 'success',
    jsonb_build_object('plan_id', target.id, 'current_plan_id', sub.plan_id)
  );
  return new_id;
end;
$$;

-- Customer: take back the open request.
create function public.withdraw_plan_change_request(p_organization_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  target_id uuid;
begin
  if not private.has_organization_role(p_organization_id, array['owner', 'admin']) then
    raise exception 'billing_access_denied' using errcode = '42501';
  end if;
  update public.plan_change_requests set status = 'withdrawn', decided_at = clock_timestamp()
  where organization_id = p_organization_id and status = 'open'
  returning id into target_id;
  if target_id is null then return false; end if;
  insert into public.audit_events (
    organization_id, actor_type, actor_user_id, action, entity_type, entity_id, outcome, metadata
  ) values (
    p_organization_id, 'user', (select auth.uid()), 'billing.plan_change_withdrawn',
    'plan_change_request', target_id, 'success', '{}'::jsonb
  );
  return true;
end;
$$;

-- Staff: open requests, oldest first, optionally for one customer.
create function public.platform_plan_requests(p_organization_id uuid default null)
returns table(
  request_id uuid, organization_id uuid, organization_name text, plan_id text,
  plan_name text, current_plan_id text, current_plan_name text,
  subscription_status text, note text, created_at timestamptz
) language plpgsql stable security definer set search_path = '' as $$
declare
  staff_role text := private.require_platform_role(
    array['platform_admin', 'platform_support', 'platform_billing']);
begin
  return query
  select r.id, r.organization_id, o.name, r.plan_id, r.plan_name, s.plan_id, p.name,
    s.status, r.note, r.created_at
  from public.plan_change_requests r
  join public.organizations o on o.id = r.organization_id
  join public.billing_subscriptions s on s.organization_id = r.organization_id
  join public.billing_plans p on p.id = s.plan_id
  where r.status = 'open'
    and (p_organization_id is null or r.organization_id = p_organization_id)
  order by r.created_at
  limit 200;
end;
$$;

-- Staff: approve (assign the plan, activating a pending account) or decline.
create function public.platform_decide_plan_request(
  p_request_id uuid, p_decision text, p_reason_code text, p_justification text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
  target public.plan_change_requests;
  sub public.billing_subscriptions;
  new_status text;
begin
  if p_decision is null or p_decision not in ('approve', 'decline') then
    raise exception 'platform_decision_invalid' using errcode = '22023';
  end if;
  select * into target from public.plan_change_requests where id = p_request_id for update;
  if not found or target.status <> 'open' then
    raise exception 'platform_plan_request_not_open' using errcode = '22023';
  end if;
  if p_decision = 'approve' then
    select * into sub from public.billing_subscriptions
    where organization_id = target.organization_id;
    -- Both record their own platform action and check the plan again.
    if sub.status = 'pending' then
      perform public.platform_activate_subscription(
        target.organization_id, target.plan_id, p_reason_code, p_justification);
    elsif sub.plan_id <> target.plan_id then
      perform public.platform_change_plan(
        target.organization_id, target.plan_id, p_reason_code, p_justification);
    end if;
  end if;
  new_status := case when p_decision = 'approve' then 'approved' else 'declined' end;
  update public.plan_change_requests set status = new_status, decided_at = clock_timestamp()
  where id = p_request_id;
  perform private.record_platform_action(staff_role, target.organization_id,
    'platform.plan_request_decided', 'plan_change_request', p_request_id, p_reason_code,
    p_justification, jsonb_build_object('status', 'open'),
    jsonb_build_object('status', new_status, 'plan_id', target.plan_id));
  return new_status;
end;
$$;

revoke all on function public.request_plan_change(uuid, text, text) from public, anon, service_role;
grant execute on function public.request_plan_change(uuid, text, text) to authenticated;
revoke all on function public.withdraw_plan_change_request(uuid) from public, anon, service_role;
grant execute on function public.withdraw_plan_change_request(uuid) to authenticated;
revoke all on function public.platform_plan_requests(uuid) from public, anon, service_role;
grant execute on function public.platform_plan_requests(uuid) to authenticated;
revoke all on function public.platform_decide_plan_request(uuid, text, text, text)
  from public, anon, service_role;
grant execute on function public.platform_decide_plan_request(uuid, text, text, text) to authenticated;
