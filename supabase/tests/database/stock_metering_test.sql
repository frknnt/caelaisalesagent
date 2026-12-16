begin;
\ir _support/seed_baseline.psql
select plan(9);

-- Stock meters fire after insert, so a skipped or upserted row is not billed.
select is(
  (select count(*)::int from pg_trigger t
   where t.tgname in ('bill_agent', 'bill_site', 'bill_seat', 'bill_connector', 'bill_storage')
     and not t.tgisinternal
     and (t.tgtype & 2) = 0),          -- bit 1 set = BEFORE
  5, 'all five stock meters run after insert');
select is(
  (select count(*)::int from pg_trigger t
   where t.tgname in ('bill_message', 'bill_ingestion') and (t.tgtype & 2) = 2),
  2, 'flow meters still run before insert');

-- Allow: a real new agent is billed once.
insert into public.agents (organization_id, site_id)
values ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101');
select is(
  (select sum(quantity) from public.usage_ledger
   where organization_id = 'b0000000-0000-4000-8000-000000000001' and metric = 'agent'),
  (select count(*)::numeric from public.agents
   where organization_id = 'b0000000-0000-4000-8000-000000000001'),
  'a new agent is billed once');

-- Deny: the draft upsert of an existing agent bills nothing.
create temporary table before_counts as
select metric, sum(quantity) as total from public.usage_ledger
where organization_id = 'b0000000-0000-4000-8000-000000000001' group by metric;
insert into public.agents (organization_id, site_id)
values ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101')
on conflict (organization_id, site_id) do nothing;
insert into public.agents (organization_id, site_id)
values ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101')
on conflict (organization_id, site_id) do nothing;
select is(
  (select sum(quantity) from public.usage_ledger
   where organization_id = 'b0000000-0000-4000-8000-000000000001' and metric = 'agent'),
  (select total from before_counts where metric = 'agent'),
  'skipped agent inserts are not billed');

-- Deny: re-adding an existing member bills no extra seat.
insert into public.memberships (organization_id, user_id, role)
select organization_id, user_id, role from public.memberships
where organization_id = 'b0000000-0000-4000-8000-000000000001' limit 1
on conflict (organization_id, user_id) do nothing;
select is(
  (select sum(quantity) from public.usage_ledger
   where organization_id = 'b0000000-0000-4000-8000-000000000001' and metric = 'seat'),
  (select total from before_counts where metric = 'seat'),
  'a skipped membership insert bills no seat');
select is(
  (select sum(quantity) from public.usage_ledger
   where organization_id = 'b0000000-0000-4000-8000-000000000001' and metric = 'seat'),
  (select count(*)::numeric from public.memberships
   where organization_id = 'b0000000-0000-4000-8000-000000000001'),
  'seat usage equals the real members');

-- Delete still releases the stock.
delete from public.agents
where organization_id = 'b0000000-0000-4000-8000-000000000001'
  and site_id = 'b0000000-0000-4000-8000-000000000101';
select is(
  (select coalesce(sum(quantity), 0) from public.usage_ledger
   where organization_id = 'b0000000-0000-4000-8000-000000000001' and metric = 'agent'),
  (select count(*)::numeric from public.agents
   where organization_id = 'b0000000-0000-4000-8000-000000000001'),
  'deleting the agent releases it');

-- The hard limit still blocks: an AFTER trigger error aborts the insert.
insert into public.billing_plans (id, name, billing_mode)
values ('stock_meter_test', 'Stock meter test', 'manual_invoice');
insert into public.plan_entitlements (plan_id, metric, soft_limit, hard_limit, grace_amount)
select 'stock_meter_test', metric,
  null, case when metric = 'agent' then 0 else null end, 0
from unnest(array['agent','site','message','ingestion','storage','seat','connector','llm_cost_micros']::text[]) metric;
update public.billing_subscriptions set plan_id = 'stock_meter_test'
where organization_id = 'b0000000-0000-4000-8000-000000000001';
select throws_ok(
  $$insert into public.agents (organization_id, site_id)
    values ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101')$$,
  'P0001', 'quota_exceeded', 'over the agent limit the insert is refused');
select is(
  (select count(*)::int from public.agents
   where organization_id = 'b0000000-0000-4000-8000-000000000001'
     and site_id = 'b0000000-0000-4000-8000-000000000101'),
  0, 'the refused agent row is not kept');

select * from finish();
rollback;
