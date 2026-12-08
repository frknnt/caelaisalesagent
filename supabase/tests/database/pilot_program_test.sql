-- P4.3 pilot program: browsers can only read; every write is an RPC with a role
-- check; consent, interviews and weekly snapshots are immutable evidence.
begin;
\ir _support/seed_baseline.psql
select plan(30);

insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after, refreshed_at)
values
  ('a1111111-0000-4000-8000-000000000901', 'a1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a2222222-0000-4000-8000-000000000902', 'a2222222-2222-4222-8222-222222222222', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a4444444-0000-4000-8000-000000000904', 'a4444444-4444-4444-8444-444444444444', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a5555555-0000-4000-8000-000000000905', 'a5555555-5555-4555-8555-555555555555', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('b1111111-0000-4000-8000-000000000901', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update set not_after = excluded.not_after, user_id = excluded.user_id;

insert into public.analytics_events (id, organization_id, site_id, event_type, session_id, lead_id, surface, properties, payload_hash, occurred_at)
values ('f4300000-0000-4000-8000-0000000000e1', 'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', 'lead', 'f4300000-0000-4000-8000-0000000000a1',
  'f4300000-0000-4000-8000-0000000000b1', 'chat', '{"qualified":true}', repeat('a', 64), now());

insert into public.agents (id, organization_id, site_id, operation_mode)
values ('f4300000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', 'automatic')
on conflict (organization_id, site_id) do update set operation_mode = 'automatic';

select ok(not has_table_privilege('anon', 'public.pilot_sites', 'select')
  and has_table_privilege('authenticated', 'public.pilot_sites', 'select')
  and not has_table_privilege('authenticated', 'public.pilot_sites', 'insert,update,delete')
  and not has_table_privilege('authenticated', 'public.pilot_consents', 'insert,update,delete')
  and not has_table_privilege('authenticated', 'public.pilot_lead_flags', 'insert,update,delete'),
  'browsers read only; no direct table writes');
select ok(not has_function_privilege('anon', 'public.register_pilot_site(uuid,text,text,uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.register_pilot_site(uuid,text,text,uuid)', 'execute'),
  'registration is authenticated-only');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000902"}';
select throws_ok($$select public.register_pilot_site('a0000000-0000-4000-8000-000000000101','other','internal_test','a1111111-1111-4111-8111-111111111111')$$,
  '42501', 'permission_denied', 'viewer cannot register a pilot site');
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000904"}';
select throws_ok($$select public.register_pilot_site('a0000000-0000-4000-8000-000000000101','other','internal_test','a1111111-1111-4111-8111-111111111111')$$,
  '42501', 'permission_denied', 'editor cannot register a pilot site');
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000901"}';
select throws_ok($$select public.register_pilot_site('a0000000-0000-4000-8000-000000000101','other','internal_test','b1111111-1111-4111-8111-111111111111')$$,
  '42501', 'permission_denied', 'tenant B owner cannot register tenant A site');

set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000901"}';
select throws_ok($$select public.register_pilot_site('a0000000-0000-4000-8000-000000000101','other','internal_test','b1111111-1111-4111-8111-111111111111')$$,
  '22023', 'owner_not_member', 'owner of another tenant cannot be assigned');
create temp table pilot_ids as
select public.register_pilot_site('a0000000-0000-4000-8000-000000000101','software_b2b','real_customer','a1111111-1111-4111-8111-111111111111') as id;
grant select on pilot_ids to authenticated;
select is((select count(*) from public.pilot_sites), 1::bigint, 'owner registers a pilot site');
select throws_ok($$select public.register_pilot_site('a0000000-0000-4000-8000-000000000101','software_b2b','real_customer','a1111111-1111-4111-8111-111111111111')$$,
  '23505', null, 'a site registers once');

select throws_ok($$select public.record_pilot_baseline((select id from pilot_ids),'2026-10-01','2026-11-01',100,120,10,5)$$,
  '23514', null, 'baseline must be a funnel (starts <= views)');
select lives_ok($$select public.record_pilot_baseline((select id from pilot_ids),'2026-10-01','2026-11-01',200,80,20,5)$$, 'valid baseline is stored');
select is(public.record_pilot_setup((select id from pilot_ids),'2026-12-01 09:00+00','2026-12-01 11:30+00'), 150, 'setup time is measured in minutes');
select throws_ok($$select public.record_pilot_setup((select id from pilot_ids),'2026-12-01 11:00+00','2026-12-01 09:00+00')$$,
  '22023', 'invalid_setup_window', 'setup cannot end before it starts');

select throws_ok($$select public.record_pilot_interview((select id from pilot_ids),'2026-12-03','yes',4,null,'ok')$$,
  '55000', 'interview_consent_required', 'interview needs a granted consent');
select lives_ok($$select public.record_pilot_consent((select id from pilot_ids),'feedback_interview',true,'pilot-v1','contract')$$, 'consent keeps purpose, version and source');
select lives_ok($$select public.record_pilot_interview((select id from pilot_ids),'2026-12-03','yes',4,null,'ok')$$, 'interview is recorded after consent');
select lives_ok($$select public.record_pilot_consent((select id from pilot_ids),'feedback_interview',false,'pilot-v1','email_confirmation')$$, 'withdrawal is a new consent row');
select throws_ok($$select public.record_pilot_interview((select id from pilot_ids),'2026-12-04','maybe',3,null,null)$$,
  '55000', 'interview_consent_required', 'withdrawn consent blocks interviews');

select throws_ok($$select public.flag_pilot_lead((select id from pilot_ids),'f4300000-0000-4000-8000-0000000000ff','spam','no_contact',false)$$,
  '22023', 'unknown_lead', 'a verdict needs a tracked lead event');
select lives_ok($$select public.flag_pilot_lead((select id from pilot_ids),'f4300000-0000-4000-8000-0000000000b1','spam','no_contact',false)$$, 'sales verdict on a tracked lead');
select lives_ok($$select public.open_pilot_issue((select id from pilot_ids),'security','low','Header review','a1111111-1111-4111-8111-111111111111')$$, 'issue gets a taxonomy, severity and owner');

-- Incident drill: a critical security issue is recorded and the agent is contained.
select lives_ok($$select public.open_pilot_issue((select id from pilot_ids),'security','critical','Drill: suspected key exposure','a1111111-1111-4111-8111-111111111111')$$, 'drill: critical security issue is recorded with an owner');
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000904"}';
select is(public.set_agent_operation_mode((select id from public.agents where site_id='a0000000-0000-4000-8000-000000000101'),'off','incident'), 'off', 'drill: an editor contains the agent on the runbook path');
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000901"}';
select is((select count(*) from public.pilot_issues where category='security' and severity='critical'), 1::bigint, 'drill: the critical issue is visible to the owner');

reset role;
select throws_ok($$update public.pilot_consents set granted = true$$, '55000', 'pilot_record_immutable', 'consent rows are immutable');
select throws_ok($$delete from public.pilot_interviews$$, '55000', 'pilot_record_immutable', 'interviews are immutable');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a5555555-5555-4555-8555-555555555555","session_id":"a5555555-0000-4000-8000-000000000905"}';
select is((select count(*) from public.pilot_lead_flags), 1::bigint, 'sales can read verdicts');
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000901"}';
select is((select count(*) from public.pilot_sites) + (select count(*) from public.pilot_consents)
  + (select count(*) from public.pilot_lead_flags) + (select count(*) from public.pilot_issues), 0::bigint, 'tenant B reads nothing of tenant A');
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000902"}';
select is((select count(*) from public.pilot_sites), 0::bigint, 'viewer reads no pilot rows');

reset role;
delete from public.pilot_sites;
select is((select count(*) from public.pilot_consents) + (select count(*) from public.pilot_interviews), 0::bigint, 'deleting a pilot site cascades through the immutable rows');
select ok((select count(*) from public.audit_events where action like 'pilot.%') >= 8, 'pilot writes are audited');

select * from finish();
rollback;
