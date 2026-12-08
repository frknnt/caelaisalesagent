begin;
\ir _support/seed_baseline.psql
select plan(21);

select ok((select relrowsecurity from pg_class where oid='public.analytics_events'::regclass), 'analytics events has RLS');
select ok(not has_table_privilege('anon','public.analytics_events','select,insert,update,delete'), 'anon has no event table privilege');
select ok(has_table_privilege('authenticated','public.analytics_events','select') and not has_table_privilege('authenticated','public.analytics_events','insert,update,delete'), 'authenticated is read-only');
select ok(has_function_privilege('service_role','public.record_analytics_event(uuid,uuid,uuid,text,uuid,uuid,text,text,text,jsonb,timestamptz)','execute')
  and not has_function_privilege('authenticated','public.record_analytics_event(uuid,uuid,uuid,text,uuid,uuid,text,text,text,jsonb,timestamptz)','execute'), 'ingestion RPC is service-only');

set local role service_role;
select is(public.record_analytics_event(
  'a0000000-0000-4000-8000-000000000811','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'view','a0000000-0000-4000-8000-000000000901',null,'page','winter-demo',null,'{"source":"pricing"}',now()-interval '10 minutes'
), true, 'first event is inserted');
select is(public.record_analytics_event(
  'a0000000-0000-4000-8000-000000000811','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'view','a0000000-0000-4000-8000-000000000901',null,'page','winter-demo',null,'{"source":"pricing"}',now()-interval '10 minutes'
), false, 'exact duplicate is a no-op');
select is((select count(*) from public.analytics_events where id='a0000000-0000-4000-8000-000000000811'),1::bigint,'duplicate stores one raw event');
select throws_ok($$select public.record_analytics_event(
  'a0000000-0000-4000-8000-000000000811','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'open','a0000000-0000-4000-8000-000000000901',null,'page','winter-demo',null,'{}',now()-interval '10 minutes')$$,
  '40001','analytics_event_idempotency_conflict','same id with changed payload conflicts');
select throws_ok($$select public.record_analytics_event(
  'a0000000-0000-4000-8000-000000000812','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'field','a0000000-0000-4000-8000-000000000901',null,'inline','winter-demo','email','{"source":"person@example.test"}',now())$$,
  '22023','analytics_properties_pii_forbidden','email is rejected from payload');
select throws_ok($$select public.record_analytics_event(
  'a0000000-0000-4000-8000-000000000813','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'field','a0000000-0000-4000-8000-000000000901',null,'inline','winter-demo','phone','{"answer":"5551234567"}',now())$$,
  '22023','analytics_properties_forbidden','non-allowlisted key is rejected');
select throws_ok($$select public.record_analytics_event(
  'a0000000-0000-4000-8000-000000000814','a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000101',
  'view','a0000000-0000-4000-8000-000000000901',null,'page',null,null,'{}',now())$$,
  '22023','analytics_event_invalid','organization and site cannot cross tenants');
select throws_ok($$select public.record_analytics_event(
  'a0000000-0000-4000-8000-000000000815','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'purchase','a0000000-0000-4000-8000-000000000901',null,'page',null,null,'{}',now())$$,
  '22023','analytics_event_invalid','unknown taxonomy event is rejected');
select throws_ok($$select public.record_analytics_event(
  'a0000000-0000-4000-8000-000000000816','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'view','a0000000-0000-4000-8000-000000000901',null,'page',null,null,'{}',now()-interval '32 days')$$,
  '22023','analytics_event_invalid','events outside offline replay window are rejected');

select is(public.record_analytics_event(
  'b0000000-0000-4000-8000-000000000811','b0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000101',
  'lead','b0000000-0000-4000-8000-000000000901','b0000000-0000-4000-8000-000000000701','chat',null,null,'{"qualified":false}',now()
),true,'other tenant event is inserted for deny proof');

set local role authenticated;
set local request.jwt.claims='{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select is((select count(*) from public.analytics_events),7::bigint,'tenant owner sees seed journey and its test event');
select is_empty($$select id from public.analytics_events where organization_id='b0000000-0000-4000-8000-000000000001'$$,'tenant owner cannot see another tenant events');
select throws_ok($$insert into public.analytics_events(id,organization_id,site_id,event_type,session_id,surface,payload_hash,occurred_at)
  values(gen_random_uuid(),'a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','view',gen_random_uuid(),'page',repeat('a',64),now())$$,
  '42501','permission denied for table analytics_events','browser cannot forge raw event rows');

set local request.jwt.claims='{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001"}';
select is((select count(*) from public.analytics_events),1::bigint,'other tenant sees only its event');

set local role anon;
select throws_ok($$select count(*) from public.analytics_events$$,'42501','permission denied for table analytics_events','anonymous raw read is denied');

set local role service_role;
select is((select count(*) from public.analytics_events where id in ('a0000000-0000-4000-8000-000000000811','b0000000-0000-4000-8000-000000000811')),2::bigint,'service raw ledger count matches accepted test inserts');
select is((select count(distinct session_id) from public.analytics_events),2::bigint,'session correlation is retained');

select * from finish();
rollback;

