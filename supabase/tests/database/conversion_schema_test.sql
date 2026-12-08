begin;
\ir _support/seed_baseline.psql
select plan(27);

insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after, refreshed_at)
values
  ('a1111111-0000-4000-8000-000000000701', 'a1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a2222222-0000-4000-8000-000000000702', 'a2222222-2222-4222-8222-222222222222', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a4444444-0000-4000-8000-000000000704', 'a4444444-4444-4444-8444-444444444444', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('b1111111-0000-4000-8000-000000000701', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update set not_after = excluded.not_after, user_id = excluded.user_id;

select ok((select bool_and(relrowsecurity) from pg_class where oid in (
  'public.conversion_schemas'::regclass, 'public.conversion_schema_versions'::regclass,
  'public.conversion_schema_events'::regclass, 'public.conversion_sessions'::regclass
)), 'RLS is enabled on all P2.1 tables');
select ok(not has_table_privilege('anon', 'public.conversion_schemas', 'select')
  and not has_table_privilege('anon', 'public.conversion_schema_versions', 'select'), 'anon cannot inspect conversion schemas');
select ok(has_table_privilege('authenticated', 'public.conversion_schemas', 'select')
  and not has_table_privilege('authenticated', 'public.conversion_schemas', 'insert,update,delete'), 'browser reads schemas but cannot mutate tables');
select ok(not has_table_privilege('authenticated', 'public.conversion_sessions', 'select,insert,update,delete'), 'visitor sessions are server-only');
select ok(not has_function_privilege('authenticated', 'public.open_conversion_session(uuid)', 'execute')
  and has_function_privilege('service_role', 'public.open_conversion_session(uuid)', 'execute'), 'session opening is service-only');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000704"}';
select lives_ok($$select public.save_conversion_schema_draft(
  'a0000000-0000-4000-8000-000000000101', null, null, 'Lead form',
  '{"contractVersion":1,"title":"Lead form","steps":[{"id":"step_one","title":"Contact","fieldIds":["email"]}],"fields":[{"id":"email","type":"email","label":"Email","required":true}],"successAction":{"type":"message","message":"Thanks"}}'::jsonb
)$$, 'editor creates a conversion draft');
select is((select count(*) from public.conversion_schemas where name = 'Lead form'), 1::bigint, 'schema aggregate is created');
select is((select state from public.conversion_schema_versions where version_number = 1), 'draft', 'first version is draft');
select is((select published_version_id from public.conversion_schemas where name = 'Lead form'), null::uuid, 'draft does not publish implicitly');
select throws_ok($$select public.save_conversion_schema_draft(
  'a0000000-0000-4000-8000-000000000101', null, null, 'Bad', '{}'::jsonb
)$$, '22023', 'invalid_conversion_schema', 'database rejects malformed client schema');
select throws_ok($$select public.save_conversion_schema_draft(
  'a0000000-0000-4000-8000-000000000101', null, null, 'Bad type',
  '{"contractVersion":1,"title":"Bad","steps":[{"id":"step_one","title":"One","fieldIds":["price"]}],"fields":[{"id":"price","type":"admin_override","label":"Price","required":true}],"successAction":{"type":"message","message":"Done"}}'::jsonb
)$$, '22023', 'invalid_conversion_schema', 'direct RPC rejects a manipulated field type');
select lives_ok($$select public.publish_conversion_schema_version(
  (select id from public.conversion_schemas where name = 'Lead form'),
  (select id from public.conversion_schema_versions where version_number = 1)
)$$, 'editor publishes version one');
select is((select state from public.conversion_schema_versions where version_number = 1), 'published', 'version one is published');

set local role service_role;
select public.open_conversion_session((select id from public.conversion_schemas where name = 'Lead form')) as opened_session_id \gset
select is((select version_number from public.conversion_schema_versions where id = (
  select schema_version_id from public.conversion_sessions where id = :'opened_session_id'
)), 1, 'open session pins published schema version one');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000704"}';
select lives_ok($$select public.save_conversion_schema_draft(
  'a0000000-0000-4000-8000-000000000101',
  (select id from public.conversion_schemas where name = 'Lead form'), null, 'Lead form',
  '{"contractVersion":1,"title":"Lead form v2","steps":[{"id":"step_one","title":"Contact","fieldIds":["email","consent"]}],"fields":[{"id":"email","type":"email","label":"Email","required":true},{"id":"consent","type":"consent","label":"Permission","required":true,"consent":{"purpose":"marketing","text":"I agree","textVersion":"v1"}}],"successAction":{"type":"message","message":"Thanks"}}'::jsonb
)$$, 'editor creates version two');
select is((select state from public.conversion_schema_versions where version_number = 1), 'published', 'new draft leaves published v1 unchanged');
select lives_ok($$select public.publish_conversion_schema_version(
  (select id from public.conversion_schemas where name = 'Lead form'),
  (select id from public.conversion_schema_versions where version_number = 2)
)$$, 'editor publishes version two');

set local role service_role;
select is((select version_number from public.conversion_schema_versions where id = (
  select schema_version_id from public.conversion_sessions where id = :'opened_session_id'
)), 1, 'open session keeps old schema after publish');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000704"}';
select lives_ok($$select public.rollback_conversion_schema_version(
  (select id from public.conversion_schemas where name = 'Lead form'),
  (select id from public.conversion_schema_versions where version_number = 1)
)$$, 'editor rolls back to v1');
select is((select version_number from public.conversion_schema_versions where id = (
  select published_version_id from public.conversion_schemas where name = 'Lead form'
)), 1, 'rollback restores exact v1 snapshot');
select is((select count(*) from public.conversion_schema_events where action = 'rollback'), 1::bigint, 'rollback appends an audit event');
select throws_ok($$select public.save_conversion_schema_draft(
  'a0000000-0000-4000-8000-000000000101',
  (select id from public.conversion_schemas where name = 'Lead form'),
  '00000000-0000-4000-8000-000000000099', 'Stale',
  '{"contractVersion":1,"title":"Stale","steps":[{"id":"step_one","title":"Contact","fieldIds":["email"]}],"fields":[{"id":"email","type":"email","label":"Email","required":true}],"successAction":{"type":"message","message":"Thanks"}}'::jsonb
)$$, '40001', 'draft_conflict', 'stale client cannot overwrite the current draft pointer');

set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000702"}';
select is((select count(*) from public.conversion_schemas), 1::bigint, 'viewer can inspect tenant schema');
select throws_ok($$select public.publish_conversion_schema_version(
  (select id from public.conversion_schemas limit 1), (select id from public.conversion_schema_versions limit 1)
)$$, '42501', 'permission_denied', 'viewer cannot publish');

set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000701"}';
select is_empty($$select id from public.conversion_schemas$$, 'another tenant cannot read schemas');
select throws_ok($$select public.rollback_conversion_schema_version(
  (select id from public.conversion_schemas limit 1), (select id from public.conversion_schema_versions limit 1)
)$$, '42501', 'permission_denied', 'another tenant cannot rollback');

set local role anon;
select throws_ok($$select id from public.conversion_schemas$$, '42501',
  'permission denied for table conversion_schemas', 'anon cannot query conversion schemas');

select * from finish();
rollback;
