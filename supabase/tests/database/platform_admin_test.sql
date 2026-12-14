begin;
\ir _support/seed_baseline.psql
select plan(38);

-- Grants ----------------------------------------------------------------------
select ok(
  has_function_privilege('service_role', 'public.platform_grant_staff(uuid,text,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.platform_grant_staff(uuid,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.platform_grant_staff(uuid,text,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.platform_revoke_staff(uuid,text)', 'execute'),
  'only the service-role operator provisions platform staff'
);
select ok(
  not has_table_privilege('authenticated', 'private.platform_staff', 'select,insert,update,delete')
  and not has_table_privilege('anon', 'private.platform_staff', 'select')
  and not has_table_privilege('service_role', 'private.platform_staff', 'select,insert'),
  'no API role reads or writes the staff table directly'
);
select ok(
  not has_table_privilege('authenticated', 'private.platform_admin_actions', 'select,insert,update,delete')
  and not has_table_privilege('service_role', 'private.platform_admin_actions', 'select,update,delete'),
  'no API role reads or writes the platform action log directly'
);
select ok(
  has_function_privilege('authenticated', 'public.platform_organizations(text)', 'execute')
  and not has_function_privilege('anon', 'public.platform_organizations(text)', 'execute')
  and not has_function_privilege('anon', 'public.platform_context()', 'execute'),
  'platform reads need a signed-in session'
);

-- Fixtures: outsider = admin, switcher = support, sales-a = billing, owner-b = revoked.
insert into public.billing_plans (id, name) values ('pilot_plus', 'Pilot Plus');
insert into public.plan_entitlements (plan_id, metric, soft_limit, hard_limit, grace_amount)
select 'pilot_plus', metric, soft_limit, hard_limit, grace_amount
from public.plan_entitlements where plan_id = 'manual_default';

set local role service_role;
select lives_ok(
  $$ select public.platform_grant_staff('c1111111-1111-4111-8111-111111111111', 'platform_admin',
       'Kurucu yönetici hesabı açıldı') $$,
  'the operator grants a platform admin'
);
select public.platform_grant_staff('e1111111-1111-4111-8111-111111111111', 'platform_support',
  'Destek ekibine katıldı');
select public.platform_grant_staff('a5555555-5555-4555-8555-555555555555', 'platform_billing',
  'Faturalama ekibine katıldı');
select public.platform_grant_staff('b1111111-1111-4111-8111-111111111111', 'platform_admin',
  'Geçici yönetici hesabı açıldı');
select public.platform_revoke_staff('b1111111-1111-4111-8111-111111111111', 'Geçici yönetici görevi bitti');
reset role;

select is(
  (select count(*)::integer from private.platform_admin_actions where action like 'platform.staff_%'),
  5, 'every staff change is logged'
);

set local role authenticated;

-- Deny: a tenant owner who is not staff.
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select is(public.platform_context(), null::jsonb, 'a non-staff user has no platform context');
select throws_ok($$ select * from public.platform_organizations() $$,
  '42501', 'platform_access_denied', 'a tenant owner cannot list other tenants');
select throws_ok(
  $$ select public.platform_organization_detail('b0000000-0000-4000-8000-000000000001') $$,
  '42501', 'platform_access_denied', 'a tenant owner cannot read another tenant through the panel');
select throws_ok(
  $$ select public.platform_set_entitlement_override('a0000000-0000-4000-8000-000000000001', 'message',
       null, 999999, null, null, 'CUSTOMER_REQUEST', 'Kendi limitimi yükseltmek istiyorum') $$,
  '42501', 'platform_access_denied', 'a tenant owner cannot raise their own limits');

-- Deny: revoked staff, even with MFA.
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok($$ select * from public.platform_organizations() $$,
  '42501', 'platform_access_denied', 'revoked staff are denied');
select is(public.platform_context(), null::jsonb, 'revoked staff have no platform context');

-- Deny: active staff without MFA.
set local request.jwt.claims = '{"sub":"c1111111-1111-4111-8111-111111111111","session_id":"c1111111-0000-4000-8000-000000000001","aal":"aal1"}';
select is(public.platform_context() ->> 'role', 'platform_admin', 'staff see their role before MFA');
select is((public.platform_context() ->> 'mfa')::boolean, false, 'the context reports a missing MFA step');
select throws_ok($$ select * from public.platform_organizations() $$,
  '42501', 'platform_mfa_required', 'staff without MFA are denied');
select ok(not private.is_marketplace_reviewer(), 'an admin without MFA is not a marketplace reviewer');

-- Allow: admin with MFA.
set local request.jwt.claims = '{"sub":"c1111111-1111-4111-8111-111111111111","session_id":"c1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select ok((select count(*) from public.platform_organizations()) >= 2, 'an admin lists tenants');
select is(
  (select count(*)::integer from public.platform_organizations('tenant-b')), 1,
  'the tenant list can be searched');
select is(
  public.platform_organization_detail('a0000000-0000-4000-8000-000000000001') #>> '{organization,slug}',
  'tenant-a', 'an admin reads tenant metadata');
select ok(
  public.platform_organization_detail('a0000000-0000-4000-8000-000000000001')::text !~ '(@example\.test|"messages"|"body")',
  'tenant detail holds no e-mail address or conversation content');
select ok(private.is_marketplace_reviewer(), 'an admin with MFA reviews marketplace templates');

select throws_ok(
  $$ select public.platform_set_entitlement_override('a0000000-0000-4000-8000-000000000001', 'message',
       null, 5000, null, null, 'CUSTOMER_REQUEST', 'kısa') $$,
  '22023', 'platform_justification_required', 'a limit change needs a written justification');
select lives_ok(
  $$ select public.platform_set_entitlement_override('a0000000-0000-4000-8000-000000000001', 'message',
       null, 5000, null, now() + interval '30 days', 'CUSTOMER_REQUEST', 'Kampanya dönemi için geçici artış') $$,
  'an admin sets a limit override');

-- Deny: support staff cannot change limits, plans or read the staff list.
set local request.jwt.claims = '{"sub":"e1111111-1111-4111-8111-111111111111","session_id":"e1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok(
  $$ select public.platform_revoke_entitlement_override('a0000000-0000-4000-8000-000000000001', 'message',
       'CUSTOMER_REQUEST', 'Destek ekibi limiti geri almak istiyor') $$,
  '42501', 'platform_access_denied', 'support staff cannot change limits');
select throws_ok(
  $$ select public.platform_change_plan('a0000000-0000-4000-8000-000000000001', 'pilot_plus',
       'UPGRADE', 'Müşteri yükseltme talep etti') $$,
  '42501', 'platform_access_denied', 'support staff cannot change plans');
select throws_ok($$ select * from public.platform_list_staff() $$,
  '42501', 'platform_access_denied', 'support staff cannot read the staff list');
select throws_ok($$ select * from public.platform_marketplace_queue() $$,
  '42501', 'platform_access_denied', 'support staff cannot review templates');
select lives_ok($$ select * from public.platform_pilot_sites() $$, 'support staff read the pilot portfolio');

-- Allow: billing staff change plans and revoke overrides, but not pilots.
set local request.jwt.claims = '{"sub":"a5555555-5555-4555-8555-555555555555","session_id":"a5555555-0000-4000-8000-000000000005","aal":"aal2"}';
select is(
  public.platform_change_plan('a0000000-0000-4000-8000-000000000001', 'pilot_plus',
    'UPGRADE', 'Müşteri yıllık plana geçti'),
  2::bigint, 'billing staff change a plan');
select lives_ok(
  $$ select public.platform_revoke_entitlement_override('a0000000-0000-4000-8000-000000000001', 'message',
       'CAMPAIGN_ENDED', 'Kampanya bitti, plan limiti geçerli') $$,
  'billing staff revoke an override');
select throws_ok($$ select * from public.platform_pilot_sites() $$,
  '42501', 'platform_access_denied', 'billing staff do not read the pilot portfolio');
select ok(
  (select bool_and(l.staff_role = 'platform_billing') and count(*) = 2 from public.platform_action_log() l),
  'billing staff read only their own actions');

-- Support access through the customer's grant.
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select public.grant_support_access('a0000000-0000-4000-8000-000000000001',
  'e1111111-1111-4111-8111-111111111111', 'incident', 4);

set local request.jwt.claims = '{"sub":"e1111111-1111-4111-8111-111111111111","session_id":"e1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select lives_ok(
  $$ select * from public.platform_support_conversations('a0000000-0000-4000-8000-000000000001') $$,
  'support staff list conversations of a tenant that granted access');
select throws_ok(
  $$ select * from public.platform_support_conversations('b0000000-0000-4000-8000-000000000001') $$,
  '42501', 'support_access_required', 'support staff cannot list a tenant without a grant');

reset role;
update public.support_access_grants
set starts_at = now() - interval '3 hours', expires_at = now() - interval '1 hour'
where support_user_id = 'e1111111-1111-4111-8111-111111111111';
set local role authenticated;
select throws_ok(
  $$ select * from public.platform_support_conversations('a0000000-0000-4000-8000-000000000001') $$,
  '42501', 'support_access_required', 'an expired grant no longer opens the tenant');

-- Audit trail.
reset role;
select ok(
  exists (select 1 from public.audit_events e
    where e.organization_id = 'a0000000-0000-4000-8000-000000000001'
      and e.action = 'platform.entitlement_override_set'
      and e.actor_user_id = 'c1111111-1111-4111-8111-111111111111'
      and e.metadata ->> 'reason_code' = 'CUSTOMER_REQUEST'),
  'the tenant sees the override in its audit trail');
select ok(
  exists (select 1 from private.platform_admin_actions a
    where a.action = 'platform.plan_changed'
      and a.before_value ->> 'plan_id' = 'manual_default'
      and a.after_value ->> 'plan_id' = 'pilot_plus'
      and a.justification = 'Müşteri yıllık plana geçti'),
  'the platform log keeps the justification and before/after values');
select throws_ok(
  $$ update private.platform_admin_actions set justification = 'değiştirildi ve gizlendi' $$,
  '42501', 'platform_action_immutable', 'the platform log is append-only');

select * from finish();
rollback;
