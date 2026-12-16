begin;
\ir _support/seed_baseline.psql
select plan(40);

-- Schema, grants and upgrade baseline ------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.model_credit_rates'::regclass),
  'model credit rates have RLS');
select ok(not has_table_privilege('anon', 'public.model_credit_rates', 'select,insert,update,delete'),
  'anon has no rate access');
select ok(has_table_privilege('authenticated', 'public.model_credit_rates', 'select')
  and not has_table_privilege('authenticated', 'public.model_credit_rates', 'insert,update,delete'),
  'the rate catalog is read-only for signed-in users');
select ok(
  has_function_privilege('service_role', 'public.reply_credit_check(uuid,text)', 'execute')
  and has_function_privilege('service_role', 'public.consume_reply_credits(uuid,text)', 'execute'),
  'the server can check and charge reply credits');
select ok(
  not has_function_privilege('authenticated', 'public.reply_credit_check(uuid,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.consume_reply_credits(uuid,text)', 'execute')
  and not has_function_privilege('anon', 'public.consume_reply_credits(uuid,text)', 'execute')
  and not has_function_privilege('authenticated', 'private.model_credit_rate(text,timestamptz)', 'execute'),
  'browser roles cannot check or charge credits');
select is(
  (select string_agg(model || '=' || credits_per_reply, ',' order by model)
   from public.model_credit_rates where valid_to is null),
  'claude-haiku-5-5=1,claude-sonnet-5-5=10,demo-1=1,demo-extractive-1=1,grounded-demo-v1=1',
  'default model costs 1 credit, the advanced model 10');
select is_empty(
  $$select p.id from public.billing_plans p where not exists (
    select 1 from public.plan_entitlements e where e.plan_id = p.id and e.metric = 'credits')$$,
  'every existing plan has a credits entitlement');
select is(
  (select hard_limit from public.plan_entitlements where plan_id = 'manual_default' and metric = 'credits'),
  null::bigint, 'existing plans stay unlimited until limits are assigned');

-- Fixtures ----------------------------------------------------------------------
-- Fixtures are written as the owner; the RPCs run as the server role below.
insert into public.billing_plans (id, name) values ('credits_twelve', 'Credits twelve'),
  ('credits_fifteen', 'Credits fifteen');
insert into public.plan_entitlements (plan_id, metric, soft_limit, hard_limit, grace_amount)
select p.id, m.metric, null, null, 0
from (values ('credits_twelve'), ('credits_fifteen')) as p(id)
cross join unnest(array['agent','site','message','ingestion','storage','seat','connector','llm_cost_micros']::text[]) as m(metric);
select is(
  (select count(*) from public.plan_entitlements where plan_id in ('credits_twelve','credits_fifteen') and metric = 'credits'),
  2::bigint, 'a new plan gets a credits row with its message row');
update public.plan_entitlements set soft_limit = 10, hard_limit = 12
where plan_id = 'credits_twelve' and metric = 'credits';
update public.plan_entitlements set hard_limit = 15
where plan_id = 'credits_fifteen' and metric = 'credits';

insert into public.organizations (id, name, public_name, slug) values
  ('f8000000-0000-4000-8000-000000000001', 'Credit F Internal', 'Credit F', 'credit-f'),
  ('f8000000-0000-4000-8000-000000000002', 'Credit G Internal', 'Credit G', 'credit-g');
update public.billing_subscriptions set plan_id = 'credits_twelve', status = 'active'
where organization_id = 'f8000000-0000-4000-8000-000000000001';
update public.billing_subscriptions set plan_id = 'credits_fifteen', status = 'active'
where organization_id = 'f8000000-0000-4000-8000-000000000002';

-- One conversation per tenant (F, G and seed tenant A), with 25 pending replies
-- each. Reply ids: f8..-81<t>.. where t is 1 (F), 2 (G), 3 (A).
do $fixture$
declare
  tenant record;
  i integer;
  visitor_message uuid;
begin
  for tenant in
    select * from (values
      (1, 'f8000000-0000-4000-8000-000000000001'::uuid, 'f8000000-0000-4000-8000-000000000101'::uuid, true),
      (2, 'f8000000-0000-4000-8000-000000000002'::uuid, 'f8000000-0000-4000-8000-000000000102'::uuid, true),
      (3, 'a0000000-0000-4000-8000-000000000001'::uuid, 'a0000000-0000-4000-8000-000000000101'::uuid, false)
    ) as t(n, org, site, new_site)
  loop
    if tenant.new_site then
      insert into public.sites (id, organization_id, name, public_name, widget_title)
      values (tenant.site, tenant.org, 'Credit Site', 'Credit Site', 'Credit Assistant');
    end if;
    insert into public.visitor_identities (id, organization_id, site_id, secret_hash)
    values (('f8000000-0000-4000-8000-00000000020' || tenant.n)::uuid, tenant.org, tenant.site,
      repeat('c', 43));
    insert into public.conversations (id, organization_id, site_id, visitor_id)
    values (('f8000000-0000-4000-8000-00000000030' || tenant.n)::uuid, tenant.org, tenant.site,
      ('f8000000-0000-4000-8000-00000000020' || tenant.n)::uuid);
    for i in 1..25 loop
      visitor_message := ('f8000000-0000-4000-80' || tenant.n || '0-' || lpad(i::text, 12, '0'))::uuid;
      insert into public.messages (id, organization_id, conversation_id, role, sender_type,
        client_message_id, body)
      values (visitor_message, tenant.org, ('f8000000-0000-4000-8000-00000000030' || tenant.n)::uuid,
        'visitor', 'visitor', gen_random_uuid(), 'Fiyat nedir?');
      insert into public.messages (id, organization_id, conversation_id, role, sender_type,
        reply_to, status, attempts, claimed_at)
      values (('f8000000-0000-4000-81' || tenant.n || '0-' || lpad(i::text, 12, '0'))::uuid,
        tenant.org, ('f8000000-0000-4000-8000-00000000030' || tenant.n)::uuid,
        'assistant', 'bot', visitor_message, 'pending', 1, now());
    end loop;
  end loop;
end;
$fixture$;
set local role service_role;

-- Allow, multiplier, at-limit and deny (F: 12 credits) ---------------------------
select is(
  (select allowed || '/' || reason || '/' || credits from public.reply_credit_check(
    'f8000000-0000-4000-8000-000000000001', 'claude-sonnet-5-5')),
  'true/ok/10', 'an advanced reply is affordable before the call');
select is(
  (select outcome || '/' || credits || '/' || used from public.consume_reply_credits(
    'f8000000-0000-4000-8110-000000000001', 'claude-sonnet-5-5')),
  'consumed/10/10', 'an advanced model reply consumes 10 credits');
select is(
  (select outcome from public.consume_reply_credits('f8000000-0000-4000-8110-000000000001', 'claude-sonnet-5-5')),
  'duplicate', 'the same reply is charged once');
select throws_ok(
  $$select public.consume_reply_credits('f8000000-0000-4000-8110-000000000001', 'claude-haiku-5-5')$$,
  '40001', 'usage_idempotency_conflict', 'a charged reply cannot be recharged at another rate');
select is(
  (select allowed || '/' || reason || '/' || used from public.reply_credit_check(
    'f8000000-0000-4000-8000-000000000001', 'claude-sonnet-5-5')),
  'false/insufficient/10', 'an advanced reply over the limit is refused before the call');
select is(
  (select outcome from public.consume_reply_credits('f8000000-0000-4000-8110-000000000002', 'claude-sonnet-5-5')),
  'rejected', 'an advanced reply past the limit is not charged');
select is(
  (select outcome || '/' || used from public.consume_reply_credits(
    'f8000000-0000-4000-8110-000000000003', 'claude-haiku-5-5')),
  'consumed/11', 'a default reply still fits');
select is(
  (select outcome || '/' || used || '/' || hard_limit from public.consume_reply_credits(
    'f8000000-0000-4000-8110-000000000004', 'claude-haiku-5-5')),
  'consumed/12/12', 'the last credit at the limit is consumed');
select is(
  (select allowed || '/' || reason from public.reply_credit_check(
    'f8000000-0000-4000-8000-000000000001', 'claude-haiku-5-5')),
  'false/insufficient', 'with no credit left the model is not called');
select is(
  (select outcome from public.consume_reply_credits('f8000000-0000-4000-8110-000000000005', 'claude-haiku-5-5')),
  'rejected', 'the next reply after the limit is refused');
select is(
  (select used from public.billing_usage_overview('f8000000-0000-4000-8000-000000000001') where metric = 'credits'),
  12::bigint, 'usage never passes the hard limit');
select is(
  (select count(*) from public.usage_alerts where organization_id = 'f8000000-0000-4000-8000-000000000001'
    and metric = 'credits' and kind in ('soft_limit','hard_limit')),
  2::bigint, 'soft and hard credit alerts are recorded');
select is(
  (select count(*) from public.usage_ledger where organization_id = 'f8000000-0000-4000-8000-000000000001'
    and metric = 'credits' and source = 'reply'),
  3::bigint, 'only charged replies are in the ledger');

-- Fail closed ---------------------------------------------------------------------
select is(
  (select allowed || '/' || reason from public.reply_credit_check(
    'f8000000-0000-4000-8000-000000000002', 'gpt-unknown')),
  'false/unknown_model', 'an unknown model is refused before the call');
select is(
  (select outcome from public.consume_reply_credits('f8000000-0000-4000-8120-000000000001', 'gpt-unknown')),
  'unknown_model', 'an unknown model is never charged as free');
select is(
  (select outcome from public.consume_reply_credits('f8000000-0000-4000-8020-000000000001', 'claude-haiku-5-5')),
  'not_found', 'a visitor message is not a reply');
select is(
  (select outcome from public.consume_reply_credits(gen_random_uuid(), 'claude-haiku-5-5')),
  'not_found', 'an unknown reply charges nobody');
select is(
  (select count(*) from public.usage_ledger where organization_id = 'f8000000-0000-4000-8000-000000000002'
    and metric = 'credits'),
  0::bigint, 'refusals write no credit usage');

-- 20 consumptions against 15 credits (G) ----------------------------------------
-- Same-session sequence here; the parallel race runs in
-- tests/e2e/harness/reply-credits.spec.ts against committed rows.
create temporary table credit_run on commit drop as
select i, (select c.outcome from public.consume_reply_credits(
  ('f8000000-0000-4000-8120-' || lpad(i::text, 12, '0'))::uuid, 'claude-haiku-5-5') as c) as outcome
from generate_series(1, 20) as i;
select is(
  (select string_agg(outcome || '=' || n, ',' order by outcome)
   from (select outcome, count(*) as n from credit_run group by outcome) as grouped),
  'consumed=15,rejected=5', '20 replies against 15 credits: 15 charged, 5 refused');
select is(
  (select used from public.billing_usage_overview('f8000000-0000-4000-8000-000000000002') where metric = 'credits'),
  15::bigint, 'the hard limit holds after 20 attempts');

-- Tenant isolation ------------------------------------------------------------------
select is(
  (select outcome from public.consume_reply_credits('f8000000-0000-4000-8130-000000000001', 'claude-haiku-5-5')),
  'consumed', 'a tenant A reply is charged');
select is(
  (select count(*) from public.usage_ledger where metric = 'credits'
    and source_id = 'f8000000-0000-4000-8130-000000000001'
    and organization_id = 'a0000000-0000-4000-8000-000000000001'),
  1::bigint, 'the charge goes to the reply''s own tenant');
select is(
  (select string_agg(used::text, ',' order by organization_id)
   from (select o.id as organization_id, u.used from public.organizations o
     cross join lateral public.billing_usage_overview(o.id) u
     where o.id in ('f8000000-0000-4000-8000-000000000001','f8000000-0000-4000-8000-000000000002')
       and u.metric = 'credits') as t),
  '12,15', 'another tenant''s reply never consumes F or G credits');

-- Pending subscription ----------------------------------------------------------------
update public.billing_subscriptions set status = 'pending'
where organization_id = 'f8000000-0000-4000-8000-000000000002';
select is(
  (select allowed || '/' || reason from public.reply_credit_check(
    'f8000000-0000-4000-8000-000000000002', 'claude-haiku-5-5')),
  'false/inactive', 'a pending plan cannot spend credits');
select is(
  (select outcome from public.consume_reply_credits('f8000000-0000-4000-8120-000000000021', 'claude-haiku-5-5')),
  'inactive', 'a pending plan is not charged');

-- Add-on credits and rate history (definitions are staff data) -----------------------
reset role;
insert into private.billing_addons (key, title, detail, metric, quantity, price_kurus, active)
values ('credits_proof', 'Kredi kaniti', '', 'credits', 1000, 0, true);
insert into public.billing_addon_purchases (organization_id, addon_key, title, metric, quantity,
  price_kurus, period_start, period_end, status, price_confirmed_at)
values ('f8000000-0000-4000-8000-000000000001', 'credits_proof', 'Kredi kaniti', 'credits', 1000, 0,
  now() - interval '1 day', now() + interval '1 day', 'active', now());
select is(
  (select allowed || '/' || hard_limit from public.reply_credit_check(
    'f8000000-0000-4000-8000-000000000001', 'claude-sonnet-5-5')),
  'true/1012', 'a +1000 credit add-on raises the limit for its period');
insert into public.model_credit_rates (model, credits_per_reply, valid_from, valid_to) values
  ('proof-model', 5, now() - interval '2 days', now() - interval '1 day'),
  ('proof-model', 7, now() - interval '1 day', null);
select is(private.model_credit_rate('proof-model', now() - interval '36 hours'), 5,
  'a past reply is priced at the rate valid then');
select is(private.model_credit_rate('proof-model', now()), 7, 'the open rate applies now');

-- Browser roles -------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select throws_ok(
  $$select public.consume_reply_credits('f8000000-0000-4000-8130-000000000002', 'claude-haiku-5-5')$$,
  '42501', null, 'a tenant user cannot charge credits directly');
select ok((select count(*) from public.model_credit_rates where valid_to is null) >= 5,
  'a signed-in user reads the rate catalog');
select throws_ok(
  $$select public.platform_set_model_credit_rate('claude-haiku-5-5', 2, 'PRICE_CHANGE', 'Kredi carpani denemesi')$$,
  '42501', 'platform_access_denied', 'only Cael billing staff change a multiplier');

select * from finish();
rollback;
