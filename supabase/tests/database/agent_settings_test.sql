begin;
\ir _support/seed_baseline.psql
select plan(27);

-- This suite can run after browser tests on the same local stack. The scoped
-- delete is transaction-local and rolled back at the end; no fixture survives.
delete from public.agents
where organization_id = 'a0000000-0000-4000-8000-000000000001'
  and site_id = 'a0000000-0000-4000-8000-000000000101';

insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after, refreshed_at)
values
  ('a1111111-0000-4000-8000-000000000601', 'a1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a2222222-0000-4000-8000-000000000602', 'a2222222-2222-4222-8222-222222222222', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a4444444-0000-4000-8000-000000000604', 'a4444444-4444-4444-8444-444444444444', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('b1111111-0000-4000-8000-000000000601', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update set not_after = excluded.not_after, user_id = excluded.user_id;

insert into public.knowledge_sources (
  id, organization_id, site_id, source_type, name, source_key, status, progress,
  created_by, publication_status, approved_at, approved_by,
  freshness_checked_at, fresh_until
) values (
  'c6000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101',
  'manual', 'P1.6 approved source', repeat('6',64), 'ready', 100,
  'a1111111-1111-4111-8111-111111111111', 'approved', now(),
  'a1111111-1111-4111-8111-111111111111', now(), now() + interval '1 day'
);

select ok((select bool_and(relrowsecurity) from pg_class where oid in (
  'public.agents'::regclass, 'public.agent_versions'::regclass,
  'public.agent_version_sources'::regclass, 'public.agent_publication_events'::regclass
)), 'RLS is enabled on every P1.6 table');
select ok(not has_table_privilege('anon', 'public.agents', 'select')
  and not has_table_privilege('anon', 'public.agent_versions', 'select'), 'anon reads no agent settings');
select ok(has_table_privilege('authenticated', 'public.agents', 'select')
  and not has_table_privilege('authenticated', 'public.agents', 'insert,update,delete'), 'browser can read but never directly mutate agents');
select ok(not has_table_privilege('authenticated', 'public.agent_versions', 'insert,update,delete')
  and not has_table_privilege('authenticated', 'public.agent_version_sources', 'insert,update,delete'), 'versions and source snapshots are RPC-only');
select ok(not has_function_privilege('authenticated', 'public.agent_consume_rate_limit(uuid, integer)', 'execute')
  and has_function_privilege('service_role', 'public.agent_consume_rate_limit(uuid, integer)', 'execute'), 'runtime rate limit is server-only');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000604"}';
select lives_ok($$select public.save_agent_draft(
  'a0000000-0000-4000-8000-000000000101', null, 'Cael Editor', 'consultative',
  'Merhaba, ben bir yapay zeka asistanıyım.', array['hukuki tavsiye'],
  'risk_or_request', 'demo', 'grounded-demo-v1', 0, 0, 30,
  array['c6000000-0000-4000-8000-000000000001']::uuid[]
)$$, 'editor creates the first draft');
select is((select state from public.agent_versions where agent_name = 'Cael Editor'), 'draft', 'first version is draft');
select is((select count(*) from public.agent_version_sources), 1::bigint, 'draft snapshots selected sources');
select is((select published_version_id from public.agents where site_id = 'a0000000-0000-4000-8000-000000000101'), null::uuid, 'saving a draft does not publish it');

select lives_ok($$select public.publish_agent_version(
  (select id from public.agents where site_id = 'a0000000-0000-4000-8000-000000000101'),
  (select id from public.agent_versions where agent_name = 'Cael Editor')
)$$, 'editor publishes a tested draft');
select is((select agent_name from public.agent_versions where id = (
  select published_version_id from public.agents where site_id = 'a0000000-0000-4000-8000-000000000101'
)), 'Cael Editor', 'published pointer selects version one');

select lives_ok($$select public.save_agent_draft(
  'a0000000-0000-4000-8000-000000000101', null, 'Cael Draft Two', 'friendly',
  'Selam, ben bir yapay zeka asistanıyım.', array['yatirim tavsiyesi'],
  'always_offer', 'demo', 'grounded-demo-v2', 0, 0, 20,
  array['c6000000-0000-4000-8000-000000000001']::uuid[]
)$$, 'editor creates a second draft');
select is((select agent_name from public.agent_versions where id = (
  select published_version_id from public.agents where site_id = 'a0000000-0000-4000-8000-000000000101'
)), 'Cael Editor', 'new draft cannot affect the published agent');
select throws_ok($$select public.save_agent_draft(
  'a0000000-0000-4000-8000-000000000101', null, 'Stale Writer', 'friendly',
  'Bu kayit stale bir yazma denemesidir.', '{}', 'request_only', 'demo',
  'grounded-demo-v3', 0, 0, 10, '{}'::uuid[]
)$$, '40001', 'draft_conflict', 'stale draft save loses deterministically');

set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000602"}';
select is((select count(*) from public.agent_versions), 2::bigint, 'viewer can inspect versions');
select throws_ok($$select public.publish_agent_version(
  (select id from public.agents limit 1), (select id from public.agent_versions where agent_name = 'Cael Draft Two')
)$$, '42501', 'permission_denied', 'viewer cannot publish');
select throws_ok($$select public.set_agent_emergency_stop((select id from public.agents limit 1), true)$$,
  '42501', 'permission_denied', 'viewer cannot change emergency stop');

set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000601"}';
select is_empty($$select id from public.agents$$, 'another tenant cannot read agent settings');
select throws_ok($$select public.publish_agent_version(
  (select id from public.agents limit 1), (select id from public.agent_versions limit 1)
)$$, '42501', 'permission_denied', 'another tenant cannot publish');

set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000604"}';
select lives_ok($$select public.publish_agent_version(
  (select id from public.agents limit 1), (select id from public.agent_versions where agent_name = 'Cael Draft Two')
)$$, 'editor publishes version two');
select is((select state from public.agent_versions where agent_name = 'Cael Editor'), 'archived', 'previous publication becomes rollback target');
select lives_ok($$select public.rollback_agent_version(
  (select id from public.agents limit 1), (select id from public.agent_versions where agent_name = 'Cael Editor')
)$$, 'one-click rollback succeeds');
select is((select agent_name from public.agent_versions where id = (
  select published_version_id from public.agents limit 1
)), 'Cael Editor', 'rollback restores the exact prior snapshot');
select is((select count(*) from public.agent_publication_events where action = 'rollback'), 1::bigint, 'rollback is auditable');
select is(public.set_agent_emergency_stop((select id from public.agents limit 1), true), true, 'editor enables emergency stop');
select ok((select emergency_stop from public.agents limit 1), 'emergency stop is immediately authoritative');

set local role service_role;
select is(public.agent_consume_rate_limit('a0000000-0000-4000-8000-000000000101', 30), 0, 'runtime rate limiter accepts the first call');

select * from finish();
rollback;
