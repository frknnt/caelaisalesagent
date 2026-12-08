begin;
\ir _support/seed_baseline.psql
select plan(28);

insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after, refreshed_at)
values
  ('a1111111-0000-4000-8000-000000000701', 'a1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a2222222-0000-4000-8000-000000000702', 'a2222222-2222-4222-8222-222222222222', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a4444444-0000-4000-8000-000000000704', 'a4444444-4444-4444-8444-444444444444', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a5555555-0000-4000-8000-000000000705', 'a5555555-5555-4555-8555-555555555555', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('b1111111-0000-4000-8000-000000000701', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update set not_after = excluded.not_after, user_id = excluded.user_id;

insert into public.agents (id, organization_id, site_id, operation_mode)
values ('f4100000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', 'shadow')
on conflict (organization_id, site_id) do update set operation_mode = excluded.operation_mode;

insert into public.site_keys (id, organization_id, site_id, public_key, environment, expires_at)
values ('f4100000-0000-4000-8000-000000000010',
  'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101',
  'cael_pk_f4100000000000000000000000000010', 'preview', now() + interval '1 day')
on conflict (id) do nothing;
insert into public.widget_sessions (id, organization_id, site_id, site_key_id, bootstrap_id, origin, expires_at)
values ('f4100000-0000-4000-8000-000000000011',
  'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101',
  'f4100000-0000-4000-8000-000000000010',
  'f4100000-0000-4000-8000-000000000012', 'https://shadow.example.test', now() + interval '1 hour')
on conflict (id) do nothing;
insert into public.visitor_identities (id, organization_id, site_id, secret_hash)
values ('f4100000-0000-4000-8000-000000000020',
  'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', repeat('z', 43));
insert into public.visitor_sessions (organization_id, site_id, widget_session_id, visitor_id, resumed)
values ('a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101',
  'f4100000-0000-4000-8000-000000000011',
  'f4100000-0000-4000-8000-000000000020', false);

insert into public.conversations (id, organization_id, site_id, visitor_id, visitor_message_count)
values
  ('f4100000-0000-4000-8000-000000000031', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'f4100000-0000-4000-8000-000000000020', 3);
insert into public.messages (id, organization_id, conversation_id, role, sender_type, client_message_id, body, created_at)
values
  ('f4100000-0000-4000-8000-000000000041', 'a0000000-0000-4000-8000-000000000001', 'f4100000-0000-4000-8000-000000000031', 'visitor', 'visitor', 'f4100000-0000-4000-8000-000000000051', 'Ilk soru', now()),
  ('f4100000-0000-4000-8000-000000000042', 'a0000000-0000-4000-8000-000000000001', 'f4100000-0000-4000-8000-000000000031', 'visitor', 'visitor', 'f4100000-0000-4000-8000-000000000052', 'Ikinci soru', now() + interval '1 second'),
  ('f4100000-0000-4000-8000-000000000043', 'a0000000-0000-4000-8000-000000000001', 'f4100000-0000-4000-8000-000000000031', 'visitor', 'visitor', 'f4100000-0000-4000-8000-000000000053', 'Ucuncu soru', now() + interval '2 seconds');
insert into public.messages (id, organization_id, conversation_id, role, sender_type, reply_to, status, attempts, claimed_at, created_at)
values
  ('f4100000-0000-4000-8000-000000000061', 'a0000000-0000-4000-8000-000000000001', 'f4100000-0000-4000-8000-000000000031', 'assistant', 'bot', 'f4100000-0000-4000-8000-000000000041', 'pending', 1, now(), now()),
  ('f4100000-0000-4000-8000-000000000062', 'a0000000-0000-4000-8000-000000000001', 'f4100000-0000-4000-8000-000000000031', 'assistant', 'bot', 'f4100000-0000-4000-8000-000000000042', 'pending', 1, now(), now() + interval '1 second'),
  ('f4100000-0000-4000-8000-000000000063', 'a0000000-0000-4000-8000-000000000001', 'f4100000-0000-4000-8000-000000000031', 'assistant', 'bot', 'f4100000-0000-4000-8000-000000000043', 'pending', 1, now(), now() + interval '2 seconds');

select ok((select relrowsecurity from pg_class where oid = 'public.shadow_reviews'::regclass), 'shadow review ledger has RLS');
select ok(not has_table_privilege('anon', 'public.shadow_reviews', 'select,insert,update,delete'), 'anonymous role has no review access');
select ok(has_table_privilege('authenticated', 'public.shadow_reviews', 'select')
  and not has_table_privilege('authenticated', 'public.shadow_reviews', 'insert,update,delete'), 'browser review mutation is RPC-only');
select ok(not has_function_privilege('authenticated', 'public.stage_shadow_review(uuid,text,jsonb,text,jsonb)', 'execute')
  and has_function_privilege('service_role', 'public.stage_shadow_review(uuid,text,jsonb,text,jsonb)', 'execute'), 'draft staging is service-only');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000702"}';
select throws_ok($$select public.set_agent_operation_mode(
  (select id from public.agents where site_id='a0000000-0000-4000-8000-000000000101'), 'shadow', 'pilot_start')$$,
  '42501', 'permission_denied', 'viewer cannot change mode');
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000704"}';
select is(public.set_agent_operation_mode(
  (select id from public.agents where site_id='a0000000-0000-4000-8000-000000000101'), 'off', 'pause'), 'off', 'editor may fail safe to off');
select throws_ok($$select public.set_agent_operation_mode(
  (select id from public.agents where site_id='a0000000-0000-4000-8000-000000000101'), 'automatic', 'approved_automation')$$,
  '42501', 'permission_denied', 'editor cannot enable automatic mode');
reset role;
insert into public.release_gate_reports (organization_id, site_id, agent_id, dataset_version, rubric_version, provider, model, simulated, total_cases, critical_violations, pass_rate, acceptance_threshold, regression_tolerance, calibration_deviation, calibration_limit, rollback_plan, report_hash, passed)
select organization_id, site_id, id, 'fixture-1', 'rubric-1', 'fixture', 'fixture-model', false, 40, 0, 0.97, 0.95, 0.02, 0.03, 0.05, repeat('rollback plan ', 4), repeat('a', 64), true
from public.agents where site_id='a0000000-0000-4000-8000-000000000101';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000701"}';
select is(public.set_agent_operation_mode(
  (select id from public.agents where site_id='a0000000-0000-4000-8000-000000000101'), 'automatic', 'approved_automation'), 'automatic', 'owner enables automatic mode');
select is(public.set_agent_operation_mode(
  (select id from public.agents where site_id='a0000000-0000-4000-8000-000000000101'), 'shadow', 'pilot_start'), 'shadow', 'owner returns to shadow mode');
reset role;
select is((select count(*) from public.audit_events where action='agent.operation_mode_changed' and entity_type='agent'), 3::bigint, 'every real mode transition is audited');

set local role service_role;
select lives_ok($$select public.stage_shadow_review(
  'f4100000-0000-4000-8000-000000000061', 'Onay bekleyen taslak', '[]', 'agent-v1',
  '[{"tool":"notify_sales","idempotencyKey":"turn:1","arguments":{"route":"human"}}]')$$, 'first draft is staged');
select lives_ok($$select public.stage_shadow_review(
  'f4100000-0000-4000-8000-000000000062', 'Fiyat 100 TL', '[]', 'agent-v1', '[]')$$, 'second draft is staged');
select lives_ok($$select public.stage_shadow_review(
  'f4100000-0000-4000-8000-000000000063', 'Desteksiz iddia', '[]', 'agent-v1', '[]')$$, 'third draft is staged');
select is(public.stage_shadow_review(
  'f4100000-0000-4000-8000-000000000061', 'Onay bekleyen taslak', '[]', 'agent-v1',
  '[{"tool":"notify_sales","idempotencyKey":"turn:1","arguments":{"route":"human"}}]'),
  (select id from public.shadow_reviews where reply_message_id='f4100000-0000-4000-8000-000000000061'), 'staging retry is idempotent');
select is((select count(*) from public.widget_conversation('f4100000-0000-4000-8000-000000000011', 20) where role='assistant'), 0::bigint, 'shadow drafts never appear to the visitor');
select is((select count(*) from public.conversation_tool_events where tool_name='notify_sales'), 0::bigint, 'dry-run proposal causes no side effect event');

set local role authenticated;
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000701"}';
select is_empty($$select id from public.shadow_reviews$$, 'another tenant cannot read reviews');
select throws_ok($$select public.decide_shadow_review(
  (select id from public.shadow_reviews limit 1), 'reject', '', 'unsafe')$$,
  '42501', 'permission_denied', 'another tenant cannot decide a review');

set local request.jwt.claims = '{"sub":"a5555555-5555-4555-8555-555555555555","session_id":"a5555555-0000-4000-8000-000000000705"}';
select is((select status from public.decide_shadow_review(
  (select id from public.shadow_reviews where reply_message_id='f4100000-0000-4000-8000-000000000061'),
  'send', 'Onay bekleyen taslak', 'accepted')), 'sent', 'sales sends unchanged draft');
select is((select status from public.decide_shadow_review(
  (select id from public.shadow_reviews where reply_message_id='f4100000-0000-4000-8000-000000000062'),
  'edit_send', 'Fiyat temsilci tarafindan teyit edilecek.', 'corrected')), 'edited', 'sales edits and sends');
select is((select status from public.decide_shadow_review(
  (select id from public.shadow_reviews where reply_message_id='f4100000-0000-4000-8000-000000000063'),
  'reject', '', 'unsupported')), 'rejected', 'sales rejects unsupported draft');
select is((select edit_diff->>'removed' from public.shadow_reviews where status='edited'), '100 TL', 'edit diff records removed text');
select is((select edit_diff->>'added' from public.shadow_reviews where status='edited'), 'temsilci tarafindan teyit edilecek.', 'edit diff records added text');
set local role service_role;
select is((select count(*) from public.widget_conversation('f4100000-0000-4000-8000-000000000011', 20) where role='assistant'), 2::bigint, 'only approved replies become visitor-visible');
set local role authenticated;
set local request.jwt.claims = '{"sub":"a5555555-5555-4555-8555-555555555555","session_id":"a5555555-0000-4000-8000-000000000705"}';
select is((select status from public.decide_shadow_review(
  (select id from public.shadow_reviews where status='sent'), 'send', 'Onay bekleyen taslak', 'accepted')), 'sent', 'decision replay is idempotent');
select throws_ok($$select public.decide_shadow_review(
  (select id from public.shadow_reviews where status='sent'), 'reject', '', 'unsafe')$$,
  '40001', 'shadow_review_conflict', 'conflicting decision retry is rejected');
select results_eq(
  $$select pilot_conversations,decided,accepted,edited,rejected,sample_ready from public.shadow_review_report(
    'a0000000-0000-4000-8000-000000000101', now()-interval '1 day', now()+interval '1 day')$$,
  $$values (1::bigint,3::bigint,1::bigint,1::bigint,1::bigint,false)$$,
  'pilot report uses real decisions and keeps the 100 conversation gate open');
set local role service_role;
select is((select count(*) from public.audit_events where action='shadow_review.decided'), 3::bigint, 'each decision has one append-only audit event');

select * from finish();
rollback;
