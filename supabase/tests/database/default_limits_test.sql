begin;
\ir _support/seed_baseline.psql
select plan(19);
select is((select string_agg(metric || '=' || hard_limit, ',' order by metric)
 from public.plan_entitlements where plan_id='manual_default' and metric in ('agent','seat','credits')),
 'agent=2,credits=2400,seat=2','Universal Start monthly base allowances');

select is((select count(*) from public.plan_entitlements
  where plan_id='manual_default' and hard_limit is not null),9::bigint,'all nine metrics are capped');
select throws_ok($$update public.plan_entitlements set hard_limit=null
  where plan_id='manual_default' and metric='credits'$$,'23514',null,'cannot clear the ceiling');

select is((select used from private.consume_entitlement(
  'a0000000-0000-4000-8000-000000000001', 'credits', 2399, 'f06-credits-1', 'adjustment', 'proof')),2399::bigint,'credits counted');
select is((select allowed from public.reply_credit_check('a0000000-0000-4000-8000-000000000001', 'claude-sonnet-5-5')),
  false,'advanced model cannot take ten when only one remains');
select is((select used from private.consume_entitlement(
  'a0000000-0000-4000-8000-000000000001', 'credits', 1, 'f06-credits-2', 'reply', 'proof2')),2400::bigint,'last credit succeeds');
select is((select reason from public.reply_credit_check('a0000000-0000-4000-8000-000000000001', 'demo-1')),
  'insufficient','no further reply permitted');
select is((select used from private.consume_entitlement(
  'a0000000-0000-4000-8000-000000000001', 'message', 2999, 'f06-messages-1', 'adjustment', 'proof')),2999::bigint,'one visitor message remains');
reset role;
insert into public.site_keys (id, organization_id, site_id, public_key, environment)
values ('a0000000-0000-4000-8000-000000000501','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','cael_pk_c0000000000000000000000000000501','production');
insert into public.widget_sessions (id, organization_id, site_id, site_key_id, bootstrap_id, origin, expires_at)
values ('a0000000-0000-4000-8000-000000000511','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','a0000000-0000-4000-8000-000000000501','f0000000-0000-4000-8000-0000000c0511','https://c.example.test', now() + interval '30 minutes');
insert into public.visitor_identities (id, organization_id, site_id, secret_hash)
values ('a0000000-0000-4000-8000-000000000521','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101', repeat('c', 43));
insert into public.visitor_sessions (organization_id, site_id, widget_session_id, visitor_id, resumed)
values ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','a0000000-0000-4000-8000-000000000511','a0000000-0000-4000-8000-000000000521', false);
set local role service_role;
select is((select outcome from public.widget_post_message_metered('a0000000-0000-4000-8000-000000000511','a0000000-0000-4000-8000-000000000551','Fiyat bilgisi alabilir miyim?')),'claimed','message inside quota reaches the agent');
select is((select outcome from public.widget_post_message_metered('a0000000-0000-4000-8000-000000000511','a0000000-0000-4000-8000-000000000552','Bir sorum daha var')),'quota_handoff','over-quota message is handed to a human');
select is((select handoff_state || ':' || handoff_reason from public.conversations where visitor_id='a0000000-0000-4000-8000-000000000521'),'human:quota_exceeded','conversation is owned by a human after the quota');

reset role;
set local role service_role;
select public.platform_grant_staff('c1111111-1111-4111-8111-111111111111', 'platform_admin',
  'Kurucu yönetici hesabı açıldı');
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select throws_ok($$select public.platform_set_plan_limits('manual_default',
  '{"credits":{"hard_limit":5000}}','POLICY_REVIEW','Kendi limitimi yükseltiyorum')$$,
  '42501','platform_access_denied','tenant cannot raise credits');
set local request.jwt.claims = '{"sub":"c1111111-1111-4111-8111-111111111111","session_id":"c1111111-0000-4000-8000-000000000001","aal":"aal2"}';
select lives_ok($$select public.platform_set_plan_limits('manual_default',
  '{"credits":{"hard_limit":2500}}','POLICY_REVIEW','Pilot kredi sınırı güncellendi')$$,
  'authorized staff can set a finite credit budget');
select ok((public.platform_organization_detail('a0000000-0000-4000-8000-000000000001')->'usage') @>
  '[{"metric":"credits","used":2400,"hard_limit":2500}]'::jsonb,'admin sees credits and preserved usage');

-- Seats: tenant B already fills both base seats of the internal plan.
reset role;
select throws_ok($$insert into public.memberships (organization_id, user_id, role)
  values ('b0000000-0000-4000-8000-000000000001','c1111111-1111-4111-8111-111111111111','viewer')$$,
  'P0001','quota_exceeded','a third member is refused at the two-seat limit');
select public.set_entitlement_override('b0000000-0000-4000-8000-000000000001',
  'seat',null,3,0,'MEMBERSHIP_FIXTURE');
select lives_ok($$insert into public.memberships (organization_id, user_id, role)
  values ('b0000000-0000-4000-8000-000000000001','c1111111-1111-4111-8111-111111111111','viewer')$$,
  'an extra seat admits the third member');
delete from public.memberships where organization_id='b0000000-0000-4000-8000-000000000001'
  and user_id='c1111111-1111-4111-8111-111111111111';
update public.entitlement_overrides set revoked_at=clock_timestamp()
where organization_id='b0000000-0000-4000-8000-000000000001' and reason_code='MEMBERSHIP_FIXTURE';

insert into public.billing_plans(id,name) values ('f06_transition','Transition');
insert into public.entitlement_overrides(organization_id,metric,hard_limit,reason_code)
values ('b0000000-0000-4000-8000-000000000001','seat',6,'F06_LEGACY_STOCK'),
       ('b0000000-0000-4000-8000-000000000001','agent',7,'CONTRACT');
select is((select hard_limit from private.effective_entitlement(
 'b0000000-0000-4000-8000-000000000001','manual_default','seat',now())),6::bigint,'existing seats remain covered');
update public.billing_subscriptions set plan_id='f06_transition'
where organization_id='b0000000-0000-4000-8000-000000000001';
select is((select count(*) from public.entitlement_overrides where organization_id='b0000000-0000-4000-8000-000000000001'
  and metric='seat' and revoked_at is null),0::bigint,'changing plans ends the protected seat cap');
select is((select hard_limit from public.entitlement_overrides where organization_id='b0000000-0000-4000-8000-000000000001'
  and metric='agent' and revoked_at is null),7::bigint,'negotiated rights remain active');

select * from finish();
rollback;
