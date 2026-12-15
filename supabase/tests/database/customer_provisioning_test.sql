begin;
\ir _support/seed_baseline.psql
select plan(32);

-- Grants ----------------------------------------------------------------------
select ok(
  has_function_privilege('authenticated', 'public.platform_create_customer(text,text,text,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.platform_create_customer(text,text,text,text,text)', 'execute')
  and has_function_privilege('authenticated', 'public.platform_activate_subscription(uuid,text,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.platform_activate_subscription(uuid,text,text,text)', 'execute'),
  'opening and activating a customer needs a signed-in session'
);

-- Existing organizations keep their status.
select is(
  (select status from public.billing_subscriptions
   where organization_id = 'a0000000-0000-4000-8000-000000000001'),
  'active', 'an existing customer stays active'
);

-- Fixtures: outsider = admin, switcher = support, sales-a = billing.
insert into public.billing_plans (id, name) values ('starter_test', 'Starter Test');
insert into public.plan_entitlements (plan_id, metric, soft_limit, hard_limit, grace_amount)
select 'starter_test', metric, null, null, 0
from public.plan_entitlements where plan_id = 'manual_default';

set local role service_role;
select public.platform_grant_staff('c1111111-1111-4111-8111-111111111111', 'platform_admin',
  'Kurucu yönetici hesabı açıldı');
select public.platform_grant_staff('e1111111-1111-4111-8111-111111111111', 'platform_support',
  'Destek ekibine katıldı');
select public.platform_grant_staff('a5555555-5555-4555-8555-555555555555', 'platform_billing',
  'Faturalama ekibine katıldı');
reset role;

set local role authenticated;

-- Deny ----------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok(
  $$ select public.platform_create_customer('Kendi Şirketim', 'kendi-sirketim', 'x@example.test',
       'NEW_CUSTOMER', 'Kendime yeni bir çalışma alanı açıyorum') $$,
  '42501', 'platform_access_denied', 'a tenant owner cannot open a customer');
select throws_ok(
  $$ select public.create_organization_invitation('a0000000-0000-4000-8000-000000000001',
       'ikinci-sahip@example.test', 'owner', now() + interval '1 day') $$,
  '42501', 'permission_denied', 'a tenant owner still cannot invite another owner');

set local request.jwt.claims = '{"sub":"e1111111-1111-4111-8111-111111111111","session_id":"e1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok(
  $$ select public.platform_create_customer('Destek Müşterisi', 'destek-musterisi', 'x@example.test',
       'NEW_CUSTOMER', 'Destek ekibi müşteri açmayı deniyor') $$,
  '42501', 'platform_access_denied', 'support staff cannot open a customer');

set local request.jwt.claims = '{"sub":"c1111111-1111-4111-8111-111111111111","session_id":"c1111111-0000-4000-8000-000000000001","aal":"aal1"}';
select throws_ok(
  $$ select public.platform_create_customer('MFA Yok', 'mfa-yok', 'x@example.test',
       'NEW_CUSTOMER', 'İki adımlı doğrulama olmadan deneme') $$,
  '42501', 'platform_mfa_required', 'an admin without MFA cannot open a customer');

-- Validation (admin with MFA) -------------------------------------------------
set local request.jwt.claims = '{"sub":"c1111111-1111-4111-8111-111111111111","session_id":"c1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok(
  $$ select public.platform_create_customer('Kötü Kısa Ad', 'Kötü Ad', 'x@example.test',
       'NEW_CUSTOMER', 'Geçersiz kısa adla müşteri açılıyor') $$,
  '22023', 'platform_customer_slug_invalid', 'a slug must be lowercase letters, digits and dashes');
select throws_ok(
  $$ select public.platform_create_customer('E-posta Yok', 'e-posta-yok', 'e-posta-degil',
       'NEW_CUSTOMER', 'Geçersiz e-postayla müşteri açılıyor') $$,
  '22023', 'platform_customer_email_invalid', 'the owner needs a valid e-mail');
select throws_ok(
  $$ select public.platform_create_customer('Mevcut Ad', 'tenant-a', 'x@example.test',
       'NEW_CUSTOMER', 'Var olan kısa adla müşteri açılıyor') $$,
  '23505', 'platform_customer_slug_taken', 'a slug in use is refused');
select throws_ok(
  $$ select public.platform_create_customer('Gerekçesiz', 'gerekcesiz', 'x@example.test',
       'NEW_CUSTOMER', 'kısa') $$,
  '22023', 'platform_justification_required', 'opening a customer needs a justification');
select is(
  (select count(*)::integer from public.organizations where slug in ('gerekcesiz', 'e-posta-yok')),
  0, 'a refused request creates nothing'
);

-- Allow -----------------------------------------------------------------------
create temporary table opened as
select public.platform_create_customer('Yeni Müşteri A.Ş.', 'yeni-musteri-as', '  Owner-B@Example.TEST ',
  'NEW_CUSTOMER', 'Sözleşme imzalandı, çalışma alanı açılıyor') as result;
grant select on opened to authenticated;
-- Staff are not tenant members: RLS hides the new rows from them, so the
-- checks below read as the database owner.
reset role;

select is(
  (select name from public.organizations where id = (select (result ->> 'organization_id')::uuid from opened)),
  'Yeni Müşteri A.Ş.', 'staff open the customer workspace'
);
select results_eq(
  $$ select status, plan_id from public.billing_subscriptions
     where organization_id = (select (result ->> 'organization_id')::uuid from opened) $$,
  $$ values ('pending'::text, 'manual_default'::text) $$,
  'a new customer starts with a pending plan'
);
select results_eq(
  $$ select email, role from public.organization_invitations
     where id = (select (result ->> 'invitation_id')::uuid from opened) $$,
  $$ values ('owner-b@example.test'::text, 'owner'::text) $$,
  'the owner is invited with a normalized e-mail'
);
select ok(
  exists(select 1 from private.platform_admin_actions
    where action = 'platform.customer_created' and reason_code = 'NEW_CUSTOMER'
      and after_value ->> 'subscription_status' = 'pending')
  and not exists(select 1 from private.platform_admin_actions
    where action = 'platform.customer_created' and after_value::text ilike '%example.test%'),
  'opening a customer is logged without the e-mail address'
);

-- Pending blocks live replies only.
select is(
  (select allowed from public.check_entitlement(
    (select (result ->> 'organization_id')::uuid from opened), 'message', 1)),
  false, 'a pending plan refuses live messages'
);
select is(
  (select allowed from public.check_entitlement(
    (select (result ->> 'organization_id')::uuid from opened), 'site', 1)),
  true, 'a pending plan still allows setting up a site'
);
select is(
  (select outcome from private.consume_entitlement(
    (select (result ->> 'organization_id')::uuid from opened), 'message', 1,
    'pending-message-0001', 'message', 'pending-message')),
  'inactive', 'a metered visitor message on a pending plan is refused'
);
select is(
  (select outcome from private.consume_entitlement(
    (select (result ->> 'organization_id')::uuid from opened), 'agent', 1,
    'pending-agent-0001', 'agent', 'pending-agent')),
  'consumed', 'an agent can be created on a pending plan'
);

-- A live visitor message on a pending plan goes to a person, not the agent.
insert into public.sites (id, organization_id, name, public_name, widget_title)
select 'f1000000-0000-4000-8000-000000000101', (result ->> 'organization_id')::uuid,
  'Bekleyen Site', 'Bekleyen Site', 'Asistan' from opened;
insert into public.site_keys (id, organization_id, site_id, public_key, environment)
select 'f1000000-0000-4000-8000-000000000501', (result ->> 'organization_id')::uuid,
  'f1000000-0000-4000-8000-000000000101', 'cael_pk_f1000000000000000000000000000501', 'production'
from opened;
insert into public.widget_sessions (id, organization_id, site_id, site_key_id, bootstrap_id, origin, expires_at)
select 'f1000000-0000-4000-8000-000000000511', (result ->> 'organization_id')::uuid,
  'f1000000-0000-4000-8000-000000000101', 'f1000000-0000-4000-8000-000000000501',
  'f1000000-0000-4000-8000-0000000f0511', 'https://bekleyen.example.test', now() + interval '30 minutes'
from opened;
insert into public.visitor_identities (id, organization_id, site_id, secret_hash)
select 'f1000000-0000-4000-8000-000000000521', (result ->> 'organization_id')::uuid,
  'f1000000-0000-4000-8000-000000000101', repeat('f', 43) from opened;
insert into public.visitor_sessions (organization_id, site_id, widget_session_id, visitor_id, resumed)
select (result ->> 'organization_id')::uuid, 'f1000000-0000-4000-8000-000000000101',
  'f1000000-0000-4000-8000-000000000511', 'f1000000-0000-4000-8000-000000000521', false from opened;
set local role service_role;
select is(
  (select outcome from public.widget_post_message_metered('f1000000-0000-4000-8000-000000000511',
    'f1000000-0000-4000-8000-000000000551', 'Fiyat alabilir miyim?')),
  'quota_handoff', 'a visitor message on a pending plan is handed to a person'
);
reset role;
select is(
  (select handoff_state || ':' || handoff_reason from public.conversations
   where visitor_id = 'f1000000-0000-4000-8000-000000000521'),
  'human:billing_inactive', 'the conversation waits in the inbox, owned by a person'
);
select is(
  (select count(*)::integer from public.messages m join public.conversations c on c.id = m.conversation_id
   where c.visitor_id = 'f1000000-0000-4000-8000-000000000521' and m.role = 'assistant'),
  0, 'the agent does not reply before a plan is assigned'
);

-- The invited owner joins.
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001","email":"owner-b@example.test"}';
select is(
  (select role from public.accept_organization_invitation(
    (select (result ->> 'invitation_id')::uuid from opened))),
  'owner', 'the invited owner joins as owner'
);
-- The owner cannot activate their own plan.
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok(
  $$ select public.platform_activate_subscription(
       (select (result ->> 'organization_id')::uuid from opened), 'starter_test',
       'CONTRACT_SIGNED', 'Kendi planımı kendim açıyorum') $$,
  '42501', 'platform_access_denied', 'a customer cannot activate their own plan');

-- Support staff cannot activate.
set local request.jwt.claims = '{"sub":"e1111111-1111-4111-8111-111111111111","session_id":"e1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok(
  $$ select public.platform_activate_subscription(
       (select (result ->> 'organization_id')::uuid from opened), 'starter_test',
       'CONTRACT_SIGNED', 'Destek ekibi planı açmayı deniyor') $$,
  '42501', 'platform_access_denied', 'support staff cannot activate a plan');

-- Billing staff activate.
set local request.jwt.claims = '{"sub":"a5555555-5555-4555-8555-555555555555","session_id":"a5555555-0000-4000-8000-000000000005","aal":"aal2"}';
select throws_ok(
  $$ select public.platform_activate_subscription(
       (select (result ->> 'organization_id')::uuid from opened), 'olmayan_plan',
       'CONTRACT_SIGNED', 'Olmayan bir plan atanıyor') $$,
  '22023', 'billing_plan_invalid', 'an unknown plan cannot be activated');
select lives_ok(
  $$ select public.platform_activate_subscription(
       (select (result ->> 'organization_id')::uuid from opened), 'starter_test',
       'CONTRACT_SIGNED', 'İlk fatura kesildi, plan açılıyor') $$,
  'billing staff activate a pending plan');
select throws_ok(
  $$ select public.platform_activate_subscription(
       (select (result ->> 'organization_id')::uuid from opened), 'starter_test',
       'CONTRACT_SIGNED', 'Aynı planı ikinci kez açıyor') $$,
  '22023', 'platform_subscription_not_pending', 'an active plan is not activated twice');
select throws_ok(
  $$ select public.platform_activate_subscription('a0000000-0000-4000-8000-000000000001',
       'starter_test', 'CONTRACT_SIGNED', 'Etkin müşteriye etkinleştirme') $$,
  '22023', 'platform_subscription_not_pending', 'an existing active customer cannot be re-activated');
reset role;

select results_eq(
  $$ select status, plan_id from public.billing_subscriptions
     where organization_id = (select (result ->> 'organization_id')::uuid from opened) $$,
  $$ values ('active'::text, 'starter_test'::text) $$,
  'activation sets the plan and opens the subscription'
);
select is(
  (select allowed from public.check_entitlement(
    (select (result ->> 'organization_id')::uuid from opened), 'message', 1)),
  true, 'an active plan accepts live messages'
);
select ok(
  exists(select 1 from private.platform_admin_actions
    where action = 'platform.subscription_activated'
      and after_value ->> 'plan_id' = 'starter_test'),
  'activation is logged'
);

select * from finish();
rollback;
