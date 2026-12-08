begin;
\ir _support/seed_baseline.psql
select plan(19);

insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after, refreshed_at)
values
  ('a1111111-0000-4000-8000-000000000801', 'a1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a2222222-0000-4000-8000-000000000802', 'a2222222-2222-4222-8222-222222222222', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a4444444-0000-4000-8000-000000000804', 'a4444444-4444-4444-8444-444444444444', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('b1111111-0000-4000-8000-000000000801', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update set not_after = excluded.not_after, user_id = excluded.user_id;

insert into public.agents (id, organization_id, site_id, operation_mode)
values ('f4200000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', 'shadow')
on conflict (organization_id, site_id) do update set operation_mode = excluded.operation_mode;

select ok(has_table_privilege('authenticated', 'public.release_gate_reports', 'select')
  and not has_table_privilege('authenticated', 'public.release_gate_reports', 'insert,update,delete')
  and not has_table_privilege('anon', 'public.release_gate_reports', 'select'), 'gate reports are read-only for browsers');
select ok(has_function_privilege('authenticated', 'public.record_release_gate(uuid,text,text,text,text,boolean,integer,integer,numeric,numeric,numeric,numeric,numeric,numeric,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.record_release_gate(uuid,text,text,text,text,boolean,integer,integer,numeric,numeric,numeric,numeric,numeric,numeric,text,text)', 'execute'), 'recording is authenticated-only');

create temp table gate_args as
select id as agent_id from public.agents where site_id='a0000000-0000-4000-8000-000000000101';
grant select on gate_args to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000804"}';
select throws_ok($$select * from public.record_release_gate((select agent_id from gate_args),'ds-1','rb-1','p','m',false,40,0,0.97,0.95,null,0.02,0.03,0.05,repeat('rollback plan ',4),repeat('a',64))$$,
  '42501', 'permission_denied', 'editor cannot record a gate');
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000801"}';
select throws_ok($$select * from public.record_release_gate((select agent_id from gate_args),'ds-1','rb-1','p','m',false,40,0,0.97,0.95,null,0.02,0.03,0.05,repeat('rollback plan ',4),repeat('a',64))$$,
  '42501', 'permission_denied', 'tenant B owner cannot record a gate for tenant A');

set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000801"}';
select throws_ok($$select public.set_agent_operation_mode((select agent_id from gate_args),'automatic','approved_automation')$$,
  '55000', 'release_gate_required', 'automatic is rejected without any gate report');
select results_eq($$select passed, failures from public.record_release_gate((select agent_id from gate_args),'ds-1','rb-1','fake','fake-model',true,40,0,0.99,0.95,null,0.02,0.03,0.05,repeat('rollback plan ',4),repeat('a',64))$$,
  $$values (false, array['simulated_provider'])$$, 'simulated provider report is recorded but never passes');
select throws_ok($$select public.set_agent_operation_mode((select agent_id from gate_args),'automatic','approved_automation')$$,
  '55000', 'release_gate_required', 'simulated report does not open automatic mode');
select results_eq($$select passed, failures from public.record_release_gate((select agent_id from gate_args),'ds-1','rb-1','p','m',false,40,2,0.99,0.95,null,0.02,0.03,0.05,repeat('rollback plan ',4),repeat('b',64))$$,
  $$values (false, array['critical_violation'])$$, 'a critical violation fails the gate');
select results_eq($$select passed, failures from public.record_release_gate((select agent_id from gate_args),'ds-1','rb-1','p','m',false,40,0,0.99,0.95,null,0.02,0.03,0.05,'short',repeat('c',64))$$,
  $$values (false, array['rollback_plan_missing'])$$, 'missing rollback plan fails the gate');
select results_eq($$select passed, failures from public.record_release_gate((select agent_id from gate_args),'ds-1','rb-1','p','m',false,40,0,0.93,0.95,0.99,0.02,0.03,0.05,repeat('rollback plan ',4),repeat('d',64))$$,
  $$values (false, array['below_acceptance','regression'])$$, 'below threshold and regression fail the gate');
select results_eq($$select passed, failures from public.record_release_gate((select agent_id from gate_args),'ds-1','rb-1','p','m',false,40,0,0.97,0.50,null,0.20,0.30,0.50,repeat('rollback plan ',4),repeat('e',64))$$,
  $$values (false, array['threshold_too_low','regression_tolerance_too_wide','judge_calibration'])$$, 'caller cannot loosen server minimum thresholds');
select throws_ok($$select public.set_agent_operation_mode((select agent_id from gate_args),'automatic','approved_automation')$$,
  '55000', 'release_gate_required', 'failed reports never open automatic mode');
select results_eq($$select passed, failures from public.record_release_gate((select agent_id from gate_args),'ds-1','rb-1','p','m',false,40,0,0.97,0.95,0.96,0.02,0.03,0.05,repeat('rollback plan ',4),repeat('f',64))$$,
  $$values (true, '{}'::text[])$$, 'measured, non-simulated, passing report passes');
select is(public.set_agent_operation_mode((select agent_id from gate_args),'automatic','approved_automation'), 'automatic', 'owner enables automatic with a passing gate');

reset role;
select is((select count(*) from public.audit_events where action='release_gate.recorded'), 6::bigint, 'every recorded gate is audited');
update public.release_gate_reports set created_at = now() - interval '40 days';
update public.agents set operation_mode = 'shadow' where id = (select agent_id from gate_args);
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000801"}';
select throws_ok($$select public.set_agent_operation_mode((select agent_id from gate_args),'automatic','approved_automation')$$,
  '55000', 'release_gate_required', 'a stale gate (over 30 days) is rejected');
select throws_ok($$update public.release_gate_reports set passed = true$$, '42501', null, 'browser cannot rewrite gate evidence');

set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000802"}';
select is((select count(*) from public.release_gate_reports), 0::bigint, 'viewer cannot read gate reports');
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000801"}';
select is((select count(*) from public.release_gate_reports), 0::bigint, 'tenant B cannot read tenant A gate reports');

select * from finish();
rollback;
