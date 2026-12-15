begin;
\ir _support/seed_baseline.psql
select plan(48);

-- Grants ----------------------------------------------------------------------
select ok(
  not has_function_privilege('anon', 'public.public_plan_catalog()', 'execute')
  and has_function_privilege('service_role', 'public.public_plan_catalog()', 'execute')
  and not has_function_privilege('anon', 'public.billing_plan_summary(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.purchase_addon(uuid,text,bigint)', 'execute'),
  'anon runs no function; the server reads the catalog, members need a session'
);
select ok(
  not has_table_privilege('authenticated', 'private.plan_prices', 'select,insert,update,delete')
  and not has_table_privilege('anon', 'private.plan_catalog', 'select')
  and not has_table_privilege('authenticated', 'private.billing_addons', 'select,insert,update')
  and not has_table_privilege('service_role', 'private.billing_settings', 'select,update'),
  'no API role reads or writes price, catalog, add-on or settings tables directly'
);
select ok(
  has_table_privilege('authenticated', 'public.billing_addon_purchases', 'select')
  and not has_table_privilege('authenticated', 'public.billing_addon_purchases', 'insert')
  and not has_table_privilege('authenticated', 'public.billing_addon_purchases', 'update')
  and not has_table_privilege('anon', 'public.billing_addon_purchases', 'select'),
  'customers only read their purchases; writes go through the RPC'
);
select ok(
  not has_function_privilege('anon', 'public.platform_set_plan_price(text,bigint,bigint,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.platform_plan_catalog()', 'execute')
  and not has_function_privilege('anon', 'public.platform_decide_addon_purchase(uuid,text,text,text)', 'execute'),
  'plan management needs a signed-in session'
);

-- Fixtures: outsider = admin, sales-a = billing, switcher = support.
set local role service_role;
select public.platform_grant_staff('c1111111-1111-4111-8111-111111111111', 'platform_admin',
  'Kurucu yönetici hesabı açıldı');
select public.platform_grant_staff('a5555555-5555-4555-8555-555555555555', 'platform_billing',
  'Faturalama ekibine katıldı');
select public.platform_grant_staff('e1111111-1111-4111-8111-111111111111', 'platform_support',
  'Destek ekibine katıldı');
reset role;

set local role authenticated;

-- Deny: support, a tenant owner and staff without MFA.
set local request.jwt.claims = '{"sub":"e1111111-1111-4111-8111-111111111111","session_id":"e1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok($$ select public.platform_plan_catalog() $$,
  '42501', 'platform_access_denied', 'support cannot read the plan catalog');
select throws_ok(
  $$ select public.platform_set_plan_price('manual_default', 100, null, 'CAMPAIGN', 'Kampanya fiyatı denemesi') $$,
  '42501', 'platform_access_denied', 'support cannot set prices');

set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok(
  $$ select public.platform_save_plan('free_for_me', 'Bedava', '', '', '[]', 'hidden', false, 1, null, true,
       'CUSTOMER_REQUEST', 'Kendime bedava plan açıyorum') $$,
  '42501', 'platform_access_denied', 'a tenant owner cannot create plans');

set local request.jwt.claims = '{"sub":"c1111111-1111-4111-8111-111111111111","session_id":"c1111111-0000-4000-8000-000000000001","aal":"aal1"}';
select throws_ok($$ select public.platform_plan_catalog() $$,
  '42501', 'platform_mfa_required', 'staff without MFA cannot read plans');

-- Admin creates plans.
set local request.jwt.claims = '{"sub":"c1111111-1111-4111-8111-111111111111","session_id":"c1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select lives_ok(
  $$ select public.platform_save_plan('team', 'Team', 'Tek markalı satış ekibi', 'Birkaç ajan, ortak gelen kutusu',
       '["Ortak gelen kutusu","CRM bağlantıları"]', 'hidden', false, 20, 14, true,
       'POLICY_REVIEW', 'Team planı katalogda açıldı') $$,
  'an admin creates a hidden plan');
select throws_ok(
  $$ select public.platform_save_plan('team', 'Team', '', '', '[]', 'public', false, 20, null, true,
       'POLICY_REVIEW', 'Fiyatsız yayınlama denemesi') $$,
  '22023', 'platform_plan_price_required', 'a plan cannot be published without a price');
select throws_ok(
  $$ select public.platform_save_plan('team', 'Team', '', '', '[]', 'hidden', false, 20, null, true,
       'POLICY_REVIEW', 'kısa') $$,
  '22023', 'platform_justification_required', 'every plan change needs a justification');

-- Billing prices it.
set local request.jwt.claims = '{"sub":"a5555555-5555-4555-8555-555555555555","session_id":"a5555555-0000-4000-8000-000000000005","aal":"aal2"}';
select lives_ok(
  $$ select public.platform_set_plan_price('team', 150000, 1500000, 'POLICY_REVIEW', 'Team liste fiyatı belirlendi') $$,
  'billing sets a monthly and annual price');
select throws_ok(
  $$ select public.platform_set_plan_price('team', 150000, 1500000, 'POLICY_REVIEW', 'Aynı fiyatı yeniden yazma') $$,
  '22023', 'platform_price_unchanged', 'the same price is not written twice');

set local request.jwt.claims = '{"sub":"c1111111-1111-4111-8111-111111111111","session_id":"c1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select lives_ok(
  $$ select public.platform_save_plan('team', 'Team', 'Tek markalı satış ekibi', 'Birkaç ajan, ortak gelen kutusu',
       '["Ortak gelen kutusu","CRM bağlantıları"]', 'public', true, 20, 14, true,
       'POLICY_REVIEW', 'Team planı sitede yayınlandı') $$,
  'a priced plan is published');
select throws_ok(
  $$ select public.platform_save_plan('team', 'Team', '', '',
       '["1","2","3","4","5","6","7","8","9","10","11","12","13"]', 'public', true, 20, null, true,
       'POLICY_REVIEW', 'Çok uzun özellik listesi') $$,
  '22023', 'platform_plan_invalid', 'a feature list is capped at twelve items');
select is(
  public.platform_set_plan_limits('team', '{"seat":{"soft_limit":4,"hard_limit":5,"grace_amount":0}}',
    'POLICY_REVIEW', 'Team kullanıcı limiti belirlendi'),
  0, 'a limit change reports how many subscribers it reaches');
select public.platform_save_plan('secret', 'Acme özel', '', '', '[]', 'hidden', false, 90, null, true,
  'SALES_AGREEMENT', 'Acme için özel paket açıldı');
select public.platform_set_plan_price('secret', 99000, null, 'SALES_AGREEMENT', 'Acme özel fiyatı');

-- The public catalog: published plans only.
set local role service_role;
select ok(
  (public.public_plan_catalog() -> 'plans') @> '[{"id":"team","monthly_kurus":150000,"annual_kurus":1500000,"recommended":true,"trial_days":14}]',
  'the public catalog shows the published price, trial and recommendation');
select ok(
  not ((public.public_plan_catalog() -> 'plans') @> '[{"id":"secret"}]')
  and not ((public.public_plan_catalog() -> 'plans') @> '[{"id":"manual_default"}]'),
  'hidden plans never reach the public catalog');
reset role;
set local role authenticated;

-- Price lock.
set local request.jwt.claims = '{"sub":"c1111111-1111-4111-8111-111111111111","session_id":"c1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select public.platform_change_plan('a0000000-0000-4000-8000-000000000001', 'team', 'UPGRADE', 'Müşteri Team planına geçti');
select public.platform_change_plan('b0000000-0000-4000-8000-000000000001', 'secret', 'SALES_AGREEMENT', 'Özel paket atandı');
reset role;
select is(
  (select plan_price_id from public.billing_subscriptions where organization_id = 'a0000000-0000-4000-8000-000000000001'),
  (select id from private.plan_prices where plan_id = 'team' and superseded_at is null),
  'a plan assignment locks the current price');
set local role authenticated;
set local request.jwt.claims = '{"sub":"a5555555-5555-4555-8555-555555555555","session_id":"a5555555-0000-4000-8000-000000000005","aal":"aal2"}';
select public.platform_set_plan_price('team', 200000, null, 'CAMPAIGN', 'Team fiyatı yükseldi');
reset role;
select is(
  (select pr.monthly_kurus from public.billing_subscriptions s
   join private.plan_prices pr on pr.id = s.plan_price_id
   where s.organization_id = 'a0000000-0000-4000-8000-000000000001'),
  150000::bigint, 'an existing customer keeps the old price after a price rise');
set local role authenticated;
select ok(
  public.platform_plan_catalog() @> '[{"id":"team","monthly_kurus":200000,"subscribers":1,"subscribers_on_old_price":1}]',
  'the panel counts subscribers still on an older price');

-- Hidden plans are visible only to their subscriber.
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select is((select count(*)::integer from public.billing_plans where id = 'secret'), 1,
  'the customer on a hidden plan sees it');
select is((select count(*)::integer from public.billing_plans where id = 'team'), 1,
  'everyone sees published plans');
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select is((select count(*)::integer from public.billing_plans where id = 'secret'), 0,
  'another tenant does not see a hidden plan');

-- Add-ons.
set local request.jwt.claims = '{"sub":"a5555555-5555-4555-8555-555555555555","session_id":"a5555555-0000-4000-8000-000000000005","aal":"aal2"}';
select lives_ok(
  $$ select public.platform_save_addon('seat', 'Ek kullanıcı', 'Bir kişi daha', 'seat', 1, 50000, true, 30,
       'POLICY_REVIEW', 'Ek kullanıcı fiyatı belirlendi') $$,
  'billing prices and enables an add-on');
select is(public.platform_set_addon_cap(1, 'ABUSE_PREVENTION', 'Ayda bir anlık ek paket yeterli'), 1,
  'billing sets the monthly instant purchase cap');

set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select is((public.billing_plan_summary('a0000000-0000-4000-8000-000000000001') ->> 'monthly_kurus')::bigint,
  150000::bigint, 'the customer sees their locked price');

set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000004","aal":"aal2"}';
select throws_ok(
  $$ select public.purchase_addon('a0000000-0000-4000-8000-000000000001', 'seat', 50000) $$,
  '42501', 'billing_access_denied', 'an editor cannot buy add-ons');
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok(
  $$ select public.purchase_addon('a0000000-0000-4000-8000-000000000001', 'seat', 50000) $$,
  '42501', 'billing_access_denied', 'another tenant cannot buy for tenant A');

set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok(
  $$ select public.purchase_addon('a0000000-0000-4000-8000-000000000001', 'seat', 40000) $$,
  '22023', 'addon_price_changed', 'a stale confirmed price is refused');
select is(
  public.purchase_addon('a0000000-0000-4000-8000-000000000001', 'seat', 50000) ->> 'status',
  'active', 'the owner buys an add-on instantly');
reset role;
select is(
  (select hard_limit from private.effective_entitlement('a0000000-0000-4000-8000-000000000001', 'team', 'seat', now())),
  6::bigint, 'an active add-on raises the hard limit for the period');
set local role authenticated;
select is(
  public.purchase_addon('a0000000-0000-4000-8000-000000000001', 'seat', 50000) ->> 'status',
  'pending', 'a purchase above the monthly cap waits for Cael');
reset role;
select is(
  (select hard_limit from private.effective_entitlement('a0000000-0000-4000-8000-000000000001', 'team', 'seat', now())),
  6::bigint, 'a pending purchase raises nothing');
select is(
  (select hard_limit from private.effective_entitlement('a0000000-0000-4000-8000-000000000001', 'team', 'seat',
    (select current_period_end + interval '1 day' from public.billing_subscriptions
     where organization_id = 'a0000000-0000-4000-8000-000000000001'))),
  5::bigint, 'the add-on ends with its billing period');
set local role authenticated;
select throws_ok(
  $$ insert into public.billing_addon_purchases (organization_id, addon_key, title, metric, quantity, price_kurus,
       period_start, period_end, status, price_confirmed_at)
     values ('a0000000-0000-4000-8000-000000000001', 'seat', 'Ek kullanıcı', 'seat', 100, 0,
       now(), now() + interval '1 month', 'active', now()) $$,
  '42501', null, 'a customer cannot write a purchase directly');

set local request.jwt.claims = '{"sub":"a3333333-3333-4333-8333-333333333333","session_id":"a3333333-0000-4000-8000-000000000003","aal":"aal2"}';
select is((select count(*)::integer from public.billing_addon_purchases), 2,
  'a tenant admin sees their purchases');
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000002","aal":"aal2"}';
select is((select count(*)::integer from public.billing_addon_purchases), 0,
  'a viewer does not see purchases');

-- Cael approves and invoices.
set local request.jwt.claims = '{"sub":"e1111111-1111-4111-8111-111111111111","session_id":"e1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok(
  $$ select public.platform_decide_addon_purchase(
       (select purchase_id from public.platform_addon_purchases() where status = 'pending' limit 1),
       'approve', 'CUSTOMER_REQUEST', 'Destek onay denemesi') $$,
  '42501', 'platform_access_denied', 'support cannot approve purchases');
set local request.jwt.claims = '{"sub":"a5555555-5555-4555-8555-555555555555","session_id":"a5555555-0000-4000-8000-000000000005","aal":"aal2"}';
select is(
  public.platform_decide_addon_purchase(
    (select purchase_id from public.platform_addon_purchases() where status = 'pending' limit 1),
    'approve', 'CUSTOMER_REQUEST', 'Müşteri ikinci kullanıcıyı istedi'),
  'active', 'billing approves a pending purchase');
reset role;
select is(
  (select hard_limit from private.effective_entitlement('a0000000-0000-4000-8000-000000000001', 'team', 'seat', now())),
  7::bigint, 'an approved purchase raises the limit');
set local role authenticated;
select lives_ok(
  $$ select public.platform_mark_addon_invoiced(
       (select purchase_id from public.platform_addon_purchases() order by created_at limit 1),
       'WORK_COMPLETED', 'Aralık faturasına eklendi') $$,
  'billing marks a purchase invoiced');
select is((select count(*)::integer from public.platform_addon_purchases()), 1,
  'an invoiced purchase leaves the to-invoice list');
select throws_ok(
  $$ select public.platform_mark_addon_invoiced(
       (select purchase_id from public.platform_addon_purchases(true) where invoiced_at is not null limit 1),
       'WORK_COMPLETED', 'İkinci kez faturalama denemesi') $$,
  '22023', 'platform_purchase_not_invoiceable', 'a purchase is invoiced once');
reset role;

-- Audit.
select is(
  (select count(*)::integer from public.audit_events
   where organization_id = 'a0000000-0000-4000-8000-000000000001' and action = 'billing.addon_purchased'),
  2, 'every purchase is in the customer audit log');
select ok(
  (select count(*) from private.platform_admin_actions where action = 'platform.plan_price_set') >= 3
  and exists (select 1 from private.platform_admin_actions where action = 'platform.addon_decided'
    and organization_id = 'a0000000-0000-4000-8000-000000000001'),
  'price changes and approvals are in the Cael log');
select throws_ok(
  $$ update private.plan_prices set monthly_kurus = 1 where plan_id = 'team' $$,
  '42501', 'plan_price_immutable', 'price history cannot be rewritten');
select throws_ok(
  $$ delete from private.plan_prices where plan_id = 'secret' $$,
  '42501', 'plan_price_immutable', 'price history cannot be deleted');

select * from finish();
rollback;
