begin;
\ir _support/seed_baseline.psql
select plan(29);

-- Schema and grants -----------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.plan_change_requests'::regclass),
  'plan requests have RLS');
select ok(
  has_table_privilege('authenticated', 'public.plan_change_requests', 'select')
  and not has_table_privilege('authenticated', 'public.plan_change_requests', 'insert,update,delete')
  and not has_table_privilege('anon', 'public.plan_change_requests', 'select'),
  'the browser can only read plan requests');
select ok(
  has_function_privilege('authenticated', 'public.request_plan_change(uuid,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.request_plan_change(uuid,text,text)', 'execute')
  and has_function_privilege('authenticated', 'public.platform_decide_plan_request(uuid,text,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.platform_decide_plan_request(uuid,text,text,text)', 'execute'),
  'requesting and deciding need a signed-in session');

-- Fixtures: one published plan, one hidden plan, staff.
insert into public.billing_plans (id, name, visibility, active) values
  ('pro_test', 'Pro Test', 'public', true),
  ('hidden_test', 'Hidden Test', 'hidden', true);
insert into public.plan_entitlements (plan_id, metric, soft_limit, hard_limit, grace_amount)
select p.plan_id, e.metric, null, null, 0
from public.plan_entitlements e
cross join (values ('pro_test'), ('hidden_test')) as p(plan_id)
where e.plan_id = 'manual_default';
insert into private.plan_catalog (plan_id, audience) values ('pro_test', 'Büyüyen ekipler'),
  ('hidden_test', 'İç plan');
insert into private.plan_prices (plan_id, monthly_kurus) values ('pro_test', 250000),
  ('hidden_test', 0);

set local role service_role;
select public.platform_grant_staff('c1111111-1111-4111-8111-111111111111', 'platform_admin',
  'Kurucu yönetici hesabı açıldı');
select public.platform_grant_staff('e1111111-1111-4111-8111-111111111111', 'platform_support',
  'Destek ekibine katıldı');
reset role;

set local role authenticated;

-- Deny: roles and plans ---------------------------------------------------------
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000001"}';
select throws_ok(
  $$ select public.request_plan_change('a0000000-0000-4000-8000-000000000001', 'pro_test') $$,
  '42501', 'billing_access_denied', 'a viewer cannot ask for a plan');
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000004"}';
select throws_ok(
  $$ select public.request_plan_change('a0000000-0000-4000-8000-000000000001', 'pro_test') $$,
  '42501', 'billing_access_denied', 'an editor cannot ask for a plan');
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001"}';
select throws_ok(
  $$ select public.request_plan_change('a0000000-0000-4000-8000-000000000001', 'pro_test') $$,
  '42501', 'billing_access_denied', 'another tenant''s owner cannot ask for tenant A');
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select throws_ok(
  $$ select public.request_plan_change('a0000000-0000-4000-8000-000000000001', 'hidden_test') $$,
  '22023', 'plan_not_available', 'a hidden plan cannot be asked for');
select throws_ok(
  $$ select public.request_plan_change('a0000000-0000-4000-8000-000000000001', 'manual_default') $$,
  '22023', 'plan_not_available', 'the internal invoice plan cannot be asked for');
select throws_ok(
  $$ select public.request_plan_change('a0000000-0000-4000-8000-000000000001', 'pro_test', repeat('x', 501)) $$,
  '22023', 'plan_request_note_too_long', 'a long note is refused');

-- Allow: owner asks, then asks again (the first is withdrawn) ------------------
select isnt(
  public.request_plan_change('a0000000-0000-4000-8000-000000000001', 'pro_test', 'Ekip büyüyor'),
  null, 'the owner asks for a published plan');
set local request.jwt.claims = '{"sub":"a3333333-3333-4333-8333-333333333333","session_id":"a3333333-0000-4000-8000-000000000003"}';
select isnt(
  public.request_plan_change('a0000000-0000-4000-8000-000000000001', 'pro_test'),
  null, 'an admin asks again');
select is(
  (select count(*)::int from public.plan_change_requests
   where organization_id = 'a0000000-0000-4000-8000-000000000001' and status = 'open'),
  1, 'the admin sees the one open request');

-- Deny: reading another tenant and as a viewer.
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001"}';
select is((select count(*)::int from public.plan_change_requests
  where organization_id = 'a0000000-0000-4000-8000-000000000001'),
  0, 'another tenant cannot read the request');
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000001"}';
select is((select count(*)::int from public.plan_change_requests), 0,
  'a viewer cannot read plan requests');

-- Deny: staff side ------------------------------------------------------------
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok(
  $$ select * from public.platform_plan_requests() $$,
  '42501', 'platform_access_denied', 'a tenant owner cannot list requests');
set local request.jwt.claims = '{"sub":"e1111111-1111-4111-8111-111111111111","session_id":"e1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select is((select count(*)::int from public.platform_plan_requests()), 1,
  'support staff see the open request');
select throws_ok(
  $$ select public.platform_decide_plan_request(
       (select request_id from public.platform_plan_requests() limit 1),
       'approve', 'SALES_APPROVED', 'Destek ekibi plan onaylamayı deniyor') $$,
  '42501', 'platform_access_denied', 'support staff cannot approve');

-- Allow: admin approves an active customer's request ----------------------------
set local request.jwt.claims = '{"sub":"c1111111-1111-4111-8111-111111111111","session_id":"c1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok(
  $$ select public.platform_decide_plan_request(
       (select request_id from public.platform_plan_requests() limit 1),
       'maybe', 'SALES_APPROVED', 'Geçersiz kararla deneme yapılıyor') $$,
  '22023', 'platform_decision_invalid', 'an unknown decision is refused');
select is(
  public.platform_decide_plan_request(
    (select request_id from public.platform_plan_requests() limit 1),
    'approve', 'SALES_APPROVED', 'Müşteri Pro planını yazılı teklifle kabul etti'),
  'approved', 'the admin approves the request');
reset role;
select is((select plan_id from public.billing_subscriptions
  where organization_id = 'a0000000-0000-4000-8000-000000000001'),
  'pro_test', 'approving assigns the requested plan');
select is((select count(*)::int from private.platform_admin_actions
  where organization_id = 'a0000000-0000-4000-8000-000000000001'
    and action in ('platform.plan_changed', 'platform.plan_request_decided')),
  2, 'the plan change and the decision are both audited');
select is((select count(*)::int from public.audit_events
  where organization_id = 'a0000000-0000-4000-8000-000000000001'
    and action = 'billing.plan_change_requested'), 2, 'each request is audited');
select is((select count(*)::int from public.plan_change_requests
  where organization_id = 'a0000000-0000-4000-8000-000000000001' and status = 'withdrawn'),
  1, 'the earlier request was withdrawn');

-- Deny: the same plan again, a decided request again.
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select throws_ok(
  $$ select public.request_plan_change('a0000000-0000-4000-8000-000000000001', 'pro_test') $$,
  '22023', 'plan_unchanged', 'the current plan cannot be asked for');
set local request.jwt.claims = '{"sub":"c1111111-1111-4111-8111-111111111111","session_id":"c1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok(
  $$ select public.platform_decide_plan_request(
       (select id from public.plan_change_requests where status = 'approved' limit 1),
       'decline', 'SALES_APPROVED', 'Karar verilmiş talebe yeniden karar') $$,
  '22023', 'platform_plan_request_not_open', 'a decided request cannot be decided again');

-- Allow: a pending account is activated by approving its request --------------
reset role;
update public.billing_subscriptions set status = 'pending'
where organization_id = 'b0000000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001"}';
select ok(public.withdraw_plan_change_request('b0000000-0000-4000-8000-000000000001') = false,
  'withdrawing with nothing open changes nothing');
select isnt(public.request_plan_change('b0000000-0000-4000-8000-000000000001', 'pro_test'), null,
  'a pending account asks for its first plan');
set local request.jwt.claims = '{"sub":"c1111111-1111-4111-8111-111111111111","session_id":"c1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select is(
  public.platform_decide_plan_request(
    (select request_id from public.platform_plan_requests('b0000000-0000-4000-8000-000000000001')),
    'approve', 'NEW_CUSTOMER', 'Pilot sözleşmesi imzalandı, plan açılıyor'),
  'approved', 'the admin approves the first plan');
reset role;
select is((select status || ':' || plan_id from public.billing_subscriptions
  where organization_id = 'b0000000-0000-4000-8000-000000000001'),
  'active:pro_test', 'approving activates the pending account on the plan');

select * from finish();
rollback;
