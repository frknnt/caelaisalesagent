-- ChatLab Universal Start reference, 2026-12-16. Only change the F06 pilot
-- defaults. Preserve negotiated limits, pricing and paid add-ons.
with reference(metric, pilot, target) as (
  values ('credits',1500,2400), ('agent',5,2), ('seat',10,2)
)
update public.plan_entitlements e set hard_limit = r.target
from reference r
where e.plan_id = 'manual_default' and e.metric = r.metric
  and e.hard_limit = r.pilot and coalesce(e.soft_limit,0) <= r.target;

-- Keep already occupied seats and assistants. Do not include paid extras in
-- the protected base, or they would be counted twice.
with existing as (
  select s.organization_id, e.metric, e.hard_limit,
    private.metric_usage(s.organization_id,e.metric,s.current_period_start)
      - (effective.hard_limit - e.hard_limit) as occupied
  from public.billing_subscriptions s
  join public.plan_entitlements e on e.plan_id = s.plan_id
  cross join lateral private.effective_entitlement(s.organization_id,s.plan_id,e.metric,now()) effective
  where s.plan_id='manual_default' and e.metric in ('agent','seat')
    and not effective.overridden
)
insert into public.entitlement_overrides (organization_id,metric,hard_limit,reason_code)
select organization_id,metric,occupied,'F06_LEGACY_STOCK'
from existing where occupied > hard_limit
on conflict (organization_id,metric) where revoked_at is null do nothing;

-- The protection belongs only to the internal plan. A later plan change
-- must not inherit a lower ceiling or lose its own contracted benefits.
create function private.end_default_stock_protection()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.entitlement_overrides set revoked_at=clock_timestamp()
  where organization_id=new.organization_id and revoked_at is null
    and reason_code='F06_LEGACY_STOCK' and metric in ('seat','agent');
  return new;
end;
$$;
revoke all on function private.end_default_stock_protection() from public, anon, authenticated;
create trigger end_default_stock_protection after update of plan_id on public.billing_subscriptions
  for each row when (old.plan_id='manual_default' and new.plan_id<>old.plan_id)
  execute function private.end_default_stock_protection();
