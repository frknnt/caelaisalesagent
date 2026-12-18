begin;
\ir _support/seed_baseline.psql
select plan(26);

-- Schema, defaults and grants ---------------------------------------------------
select is_empty(
  $$select id from public.billing_plans
    where not (feature_live_chat and feature_memory and feature_insights)
      and id not like 'e2e\_%' and id not like 'race\_%'$$,
  'every existing plan keeps live chat, memory and insights on');
select col_not_null('public', 'billing_plans', 'feature_live_chat', 'live chat flag is required');
select col_default_is('public', 'billing_plans', 'feature_memory', 'true', 'new plans start with memory on');
select ok(
  has_function_privilege('authenticated', 'public.plan_features(uuid)', 'execute')
  and has_function_privilege('service_role', 'public.plan_features(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.plan_features(uuid)', 'execute'),
  'members and the server read plan flags; anonymous visitors cannot');
select ok(
  not has_function_privilege('authenticated', 'private.plan_feature_enabled(uuid,text)', 'execute')
  and not has_function_privilege('anon', 'private.plan_features(uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.platform_set_plan_features(text,jsonb,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.platform_set_plan_features(text,jsonb,text,text)', 'execute'),
  'private helpers and staff writes are not exposed');

-- Fixtures: tenant B moves to a plan without the three features.
insert into public.billing_plans (id, name, feature_live_chat, feature_memory, feature_insights)
values ('flags_off', 'Flags off', false, false, false);
insert into public.plan_entitlements (plan_id, metric, soft_limit, hard_limit, grace_amount)
select 'flags_off', m.metric, null, null, 0
from unnest(array['agent','site','message','ingestion','storage','seat','connector','llm_cost_micros']::text[]) as m(metric);
update public.billing_subscriptions set plan_id = 'flags_off'
where organization_id = 'b0000000-0000-4000-8000-000000000001';
update public.sites set live_chat_enabled = false, conversation_summaries_enabled = false,
  customer_profile_memory_enabled = false, cross_conversation_personalization_enabled = false
where id = 'b0000000-0000-4000-8000-000000000101';

select is(private.plan_feature_enabled('a0000000-0000-4000-8000-000000000001', 'insights'), true,
  'open plan: insights on');
select is(private.plan_feature_enabled('b0000000-0000-4000-8000-000000000001', 'insights'), false,
  'locked plan: insights off');
select throws_ok(
  $$ select private.plan_feature_enabled('a0000000-0000-4000-8000-000000000001', 'voice') $$,
  '22023', 'plan_feature_invalid', 'an unknown feature is refused');
select is(private.plan_features('00000000-0000-4000-8000-0000000000ff'),
  '{"live_chat": false, "memory": false, "insights": false}'::jsonb,
  'a tenant without a subscription gets nothing');

-- Members read their own flags, not another tenant's ------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001","aal":"aal1"}';
select is(public.plan_features('a0000000-0000-4000-8000-000000000001'),
  '{"live_chat": true, "memory": true, "insights": true}'::jsonb, 'allow: owner A reads an open plan');
select throws_ok(
  $$ select public.plan_features('b0000000-0000-4000-8000-000000000001') $$,
  '42501', 'plan_features_access_denied', 'deny: owner A cannot read tenant B flags');

-- The server role (widget runtime) reads any tenant, through the request claims.
reset role;
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
select lives_ok($$ select public.plan_features('b0000000-0000-4000-8000-000000000001') $$,
  'allow: service role reads tenant B flags');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001","aal":"aal1"}';

-- Open plan: switching the features on works.
select lives_ok(
  $$ update public.sites set live_chat_enabled = true, conversation_summaries_enabled = true
     where id = 'a0000000-0000-4000-8000-000000000101' $$,
  'allow: open plan turns live chat and summaries on');

set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001","aal":"aal1"}';
select is(public.plan_features('b0000000-0000-4000-8000-000000000001'),
  '{"live_chat": false, "memory": false, "insights": false}'::jsonb, 'owner B sees the locked flags');
select throws_ok(
  $$ update public.sites set live_chat_enabled = true where id = 'b0000000-0000-4000-8000-000000000101' $$,
  '42501', 'plan_feature_locked:live_chat', 'deny: locked plan cannot turn live chat on');
select throws_ok(
  $$ update public.sites set customer_profile_memory_enabled = true where id = 'b0000000-0000-4000-8000-000000000101' $$,
  '42501', 'plan_feature_locked:memory', 'deny: locked plan cannot turn memory on');
select throws_ok(
  $$ update public.sites set conversation_summaries_enabled = true where id = 'b0000000-0000-4000-8000-000000000101' $$,
  '42501', 'plan_feature_locked:memory', 'deny: locked plan cannot turn summaries on');
select lives_ok(
  $$ update public.sites set live_chat_online_message = 'Ekibimiz şimdi burada.'
     where id = 'b0000000-0000-4000-8000-000000000101' $$,
  'other site settings still save on a locked plan');
reset role;

-- A setting stored before the downgrade stays, and the flag is what counts.
update public.billing_subscriptions set plan_id = 'flags_off'
where organization_id = 'a0000000-0000-4000-8000-000000000001';
select is((select live_chat_enabled from public.sites where id = 'a0000000-0000-4000-8000-000000000101'),
  true, 'downgrade keeps the stored setting for a later upgrade');
select lives_ok(
  $$ update public.sites set live_chat_enabled = false where id = 'a0000000-0000-4000-8000-000000000101' $$,
  'turning a locked feature off is allowed');
update public.billing_subscriptions set plan_id = 'manual_default'
where organization_id = 'a0000000-0000-4000-8000-000000000001';

-- A new site on a locked plan starts with the features off.
insert into public.sites (id, organization_id, name, public_name, widget_title)
values ('b0000000-0000-4000-8000-0000000001f1', 'b0000000-0000-4000-8000-000000000001',
  'Flags Site', 'Flags Site', 'Flags Assistant');
select is(
  (select row(live_chat_enabled, conversation_summaries_enabled, customer_profile_memory_enabled,
     cross_conversation_personalization_enabled)::text
   from public.sites where id = 'b0000000-0000-4000-8000-0000000001f1'),
  '(f,f,f,f)', 'a new site on a locked plan starts with the features off');

-- Staff change flags with an audit record; others cannot -------------------------
set local role service_role;
select public.platform_grant_staff('c1111111-1111-4111-8111-111111111111', 'platform_admin',
  'Kurucu yönetici hesabı açıldı');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok(
  $$ select public.platform_set_plan_features('flags_off', '{"insights": true}', 'CUSTOMER_REQUEST', 'Kendime analiz açıyorum') $$,
  '42501', 'platform_access_denied', 'deny: a tenant owner cannot change plan flags');
set local request.jwt.claims = '{"sub":"c1111111-1111-4111-8111-111111111111","session_id":"c1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok(
  $$ select public.platform_set_plan_features('flags_off', '{"voice": true}', 'POLICY_REVIEW', 'Bilinmeyen bayrak denemesi') $$,
  '22023', 'platform_plan_features_invalid', 'an unknown flag is refused');
select is(
  public.platform_set_plan_features('flags_off', '{"insights": true}', 'POLICY_REVIEW', 'Analiz bu pakete eklendi'),
  1, 'allow: staff turn insights on for the plan');
reset role;
select is(private.plan_features('b0000000-0000-4000-8000-000000000001'),
  '{"live_chat": false, "memory": false, "insights": true}'::jsonb, 'only the named flag changed');
select is(
  (select after_value -> 'features' from private.platform_admin_actions
   where action = 'platform.plan_features_set' order by created_at desc limit 1),
  '{"live_chat": false, "memory": false, "insights": true}'::jsonb, 'the change is audited');

select * from finish();
rollback;
