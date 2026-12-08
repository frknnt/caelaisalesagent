-- P5.1 CRM outcomes: service-only ingestion, tenant-safe reads and deterministic conflict resolution.
begin;
\ir _support/seed_baseline.psql
select plan(35);

select ok((select bool_and(relrowsecurity) from pg_class where oid in (
  'public.crm_lost_reasons'::regclass,'public.crm_opportunities'::regclass,
  'public.crm_outcome_events'::regclass,'public.crm_conflicts'::regclass,
  'public.crm_sync_states'::regclass)), 'all CRM tables have RLS');
select ok(not has_table_privilege('anon','public.crm_opportunities','select,insert,update,delete'), 'anon has no CRM table privileges');
select ok(has_table_privilege('authenticated','public.crm_opportunities','select')
  and not has_table_privilege('authenticated','public.crm_opportunities','insert,update,delete'), 'authenticated is read-only');
select ok(has_function_privilege('service_role','public.record_crm_outcome(uuid,uuid,uuid,uuid,text,uuid,uuid,uuid,uuid,text,text,text,text,text,text,text,text,bigint,text,timestamptz)','execute')
  and not has_function_privilege('authenticated','public.record_crm_outcome(uuid,uuid,uuid,uuid,text,uuid,uuid,uuid,uuid,text,text,text,text,text,text,text,text,bigint,text,timestamptz)','execute'), 'CRM ingestion is service-only');
select ok(has_function_privilege('authenticated','public.record_manual_crm_outcome(uuid,uuid,text,text,text,text,text,text,bigint,text,timestamptz,boolean)','execute')
  and not has_function_privilege('anon','public.record_manual_crm_outcome(uuid,uuid,text,text,text,text,text,text,bigint,text,timestamptz,boolean)','execute'), 'manual fallback is authenticated-only');
select is((select erasure from private.personal_data_inventory where table_name='crm_opportunities'),'anonymize','CRM attribution is covered by the privacy inventory');
select ok(not has_function_privilege('authenticated','private.record_crm_candidate(uuid,uuid,uuid,uuid,text,uuid,uuid,uuid,uuid,text,text,boolean,text,text,text,text,text,text,bigint,text,timestamptz,uuid)','execute')
  and not has_function_privilege('anon','private.record_crm_candidate(uuid,uuid,uuid,uuid,text,uuid,uuid,uuid,uuid,text,text,boolean,text,text,text,text,text,text,bigint,text,timestamptz,uuid)','execute'), 'private CRM writer cannot be called directly');
select is((select count(*) from pg_trigger where tgname like 'crm_anonymize_%_before_delete' and not tgisinternal),4::bigint,'subject deletion paths clear CRM attribution links');

set local role service_role;
select is(public.record_crm_outcome(
  'f5100000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',null,
  'deal-order',null,'f5100000-0000-4000-8000-000000000101','f5100000-0000-4000-8000-000000000201',null,'variant-a','crm_webhook','snapshot',
  'won','Won','won',null,null,250000,'TRY','2026-12-05 10:00+00'), true, 'first CRM outcome is inserted');
select is(public.record_crm_outcome(
  'f5100000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',null,
  'deal-order',null,'f5100000-0000-4000-8000-000000000101','f5100000-0000-4000-8000-000000000201',null,'variant-a','crm_webhook','snapshot',
  'won','Won','won',null,null,250000,'TRY','2026-12-05 10:00+00'), false, 'exact duplicate outcome is a no-op');
select is((select count(*) from public.crm_outcome_events where id='f5100000-0000-4000-8000-000000000001'),1::bigint,'duplicate stores one immutable event');
select is(public.record_crm_outcome(
  'f5100000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',null,
  'deal-order',null,'f5100000-0000-4000-8000-000000000101','f5100000-0000-4000-8000-000000000201',null,'variant-a','crm_webhook','snapshot',
  'won','Won','won',null,null,250000,'TRY','2026-12-05 13:00+03'), false, 'same instant in another timezone offset is the same duplicate');
select throws_ok($$select public.record_crm_outcome(
  'f5100000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',null,
  'deal-order',null,'f5100000-0000-4000-8000-000000000101','f5100000-0000-4000-8000-000000000201',null,'variant-a','crm_webhook','snapshot',
  'lost','Lost','lost','price','Price',null,null,'2026-12-05 10:00+00')$$,
  '40001','crm_event_idempotency_conflict','same event ID with changed payload conflicts');

select is(public.record_crm_outcome(
  'f5100000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',null,
  'deal-order',null,null,null,null,null,'crm_pull','stage','qualified','Qualified',null,null,null,null,null,'2026-12-04 10:00+00'), true, 'out-of-order stage is retained');
select is((select current_stage_key from public.crm_opportunities where external_id='deal-order'),'won','older stage does not rewind canonical stage');
select is((select count(*) from public.crm_outcome_events e join public.crm_opportunities o on o.id=e.opportunity_id where o.external_id='deal-order'),2::bigint,'stage history keeps both ordered and late events');
select is((select outcome from public.crm_opportunities where external_id='deal-order'),'won','canonical outcome remains won');
select is((select revenue_minor from public.crm_opportunities where external_id='deal-order'),250000::bigint,'revenue minor units remain exact');
select is((select currency from public.crm_opportunities where external_id='deal-order'),'TRY','currency is stored with revenue');
select throws_ok($$select public.record_crm_outcome(
  'f5100000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',null,
  'bad-currency',null,null,null,null,null,'crm_pull','revenue',null,null,null,null,null,100,'try','2026-12-05 11:00+00')$$,
  '22023','crm_event_invalid','lowercase currency is rejected');
select throws_ok($$select public.record_crm_outcome(
  'f5100000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000101',null,
  'cross-tenant',null,null,null,null,null,'crm_pull','outcome',null,null,'won',null,null,null,null,'2026-12-05 11:00+00')$$,
  '42501','crm_tenant_denied','organization and site cannot cross tenants');
select is((select status from public.crm_sync_states where organization_id='a0000000-0000-4000-8000-000000000001' order by updated_at desc limit 1),'synced','successful CRM ingestion is visible');

reset role;
insert into auth.sessions(id,user_id,created_at,updated_at,aal,not_after,refreshed_at) values
  ('f5100000-0000-4000-8000-000000000901','a1111111-1111-4111-8111-111111111111',now(),now(),'aal1',now()+interval '1 day',now()),
  ('f5100000-0000-4000-8000-000000000902','a5555555-5555-4555-8555-555555555555',now(),now(),'aal1',now()+interval '1 day',now()),
  ('f5100000-0000-4000-8000-000000000903','b1111111-1111-4111-8111-111111111111',now(),now(),'aal1',now()+interval '1 day',now())
on conflict(id) do update set not_after=excluded.not_after;

set local role authenticated;
set local request.jwt.claims='{"sub":"a5555555-5555-4555-8555-555555555555","session_id":"f5100000-0000-4000-8000-000000000902"}';
select is(public.record_manual_crm_outcome(
  'f5100000-0000-4000-8000-000000000011',(select id from public.crm_opportunities where external_id='deal-order'),
  'outcome',null,null,'lost','budget','Budget',null,null,'2026-12-05 12:00+00',false),true,'sales can add ordinary manual fallback');
select is((select outcome from public.crm_opportunities where external_id='deal-order'),'won','ordinary manual outcome cannot override CRM');
select throws_ok($$select public.record_manual_crm_outcome(
  'f5100000-0000-4000-8000-000000000012',(select id from public.crm_opportunities where external_id='deal-order'),
  'outcome',null,null,'lost','budget','Budget',null,null,'2026-12-05 13:00+00',true)$$,
  '42501','crm_override_permission_denied','sales cannot request authoritative override');

set local request.jwt.claims='{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"f5100000-0000-4000-8000-000000000901"}';
select is(public.record_manual_crm_outcome(
  'f5100000-0000-4000-8000-000000000013',(select id from public.crm_opportunities where external_id='deal-order'),
  'snapshot',null,null,'lost','budget','Budget',225000,'TRY','2026-12-05 13:00+00',true),true,'owner can record explicit audited override');
select is((select outcome from public.crm_opportunities where external_id='deal-order'),'lost','explicit owner override becomes canonical');
select ok((select count(*) from public.crm_conflicts where opportunity_id=(select id from public.crm_opportunities where external_id='deal-order')) >= 2,'manual and CRM conflicts are audited');
select is((select variant_key from public.crm_opportunities where external_id='deal-order'),'variant-a','lead session and variant attribution survive outcome updates');

select ok((select count(*) from public.crm_opportunities where organization_id='a0000000-0000-4000-8000-000000000001') >= 1,'own tenant member reads CRM opportunities');
select throws_ok($$insert into public.crm_opportunities(organization_id,site_id,external_id)
  values('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','direct-write')$$,
  '42501','permission denied for table crm_opportunities','members cannot write CRM tables directly');
select throws_ok($$select private.record_crm_candidate('f5100000-0000-4000-8000-000000000014','a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101',null,'bypass',null,null,null,null,null,'crm_pull',false,'outcome',null,null,'won',
  null,null,null,null,now(),null)$$,'42501',null,'members cannot bypass guarded CRM entry points');

set local request.jwt.claims='{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"f5100000-0000-4000-8000-000000000903"}';
select is((select count(*) from public.crm_opportunities where organization_id='a0000000-0000-4000-8000-000000000001'),0::bigint,'other tenant reads no CRM opportunities');
select is((select count(*) from public.crm_outcome_events where organization_id='a0000000-0000-4000-8000-000000000001'),0::bigint,'other tenant reads no outcome history');

set local role anon;
select throws_ok($$select count(*) from public.crm_opportunities$$,'42501','permission denied for table crm_opportunities','anonymous CRM read is denied');

select * from finish();
rollback;
