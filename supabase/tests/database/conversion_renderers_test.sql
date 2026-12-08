begin;
\ir _support/seed_baseline.psql
select plan(23);

insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after, refreshed_at)
values
  ('a4444444-0000-4000-8000-000000000714', 'a4444444-4444-4444-8444-444444444444', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('b1111111-0000-4000-8000-000000000711', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update set not_after = excluded.not_after, user_id = excluded.user_id;

select ok((select relrowsecurity from pg_class where oid = 'public.conversion_completion_events'::regclass),
  'completion events have RLS');
select ok(not has_table_privilege('anon', 'public.conversion_completion_events', 'select'),
  'anon cannot inspect completion analytics');
select ok(has_table_privilege('authenticated', 'public.conversion_completion_events', 'select')
  and not has_table_privilege('authenticated', 'public.conversion_completion_events', 'insert,update,delete'),
  'members read analytics but cannot forge them');
select ok(not has_function_privilege('authenticated', 'public.open_conversion_session_v2(uuid,uuid,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.complete_conversion_session(uuid,jsonb,jsonb)', 'execute')
  and has_function_privilege('service_role', 'public.open_conversion_session_v2(uuid,uuid,text)', 'execute')
  and has_function_privilege('service_role', 'public.complete_conversion_session(uuid,jsonb,jsonb)', 'execute'),
  'session mutation functions are service-only');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000714"}';
select lives_ok($$select public.save_conversion_schema_draft(
  'a0000000-0000-4000-8000-000000000101', null, null, 'Renderer proof',
  '{"contractVersion":1,"title":"Contact","steps":[{"id":"step_one","title":"Contact","fieldIds":["email","consent"]}],"fields":[{"id":"email","type":"email","label":"Email","required":true},{"id":"consent","type":"consent","label":"Permission","required":true,"consent":{"purpose":"contact","text":"I agree","textVersion":"v1"}}],"successAction":{"type":"message","message":"Thanks"}}'::jsonb
)$$, 'editor creates renderer schema');
select lives_ok($$select public.publish_conversion_schema_version(
  (select id from public.conversion_schemas where name = 'Renderer proof'),
  (select draft_version_id from public.conversion_schemas where name = 'Renderer proof')
)$$, 'editor publishes renderer schema');

set local role service_role;
select throws_ok($$select public.open_conversion_session_v2(
  (select id from public.conversion_schemas where name = 'Renderer proof'),
  (select published_version_id from public.conversion_schemas where name = 'Renderer proof'), 'popup'
)$$, '22023', 'invalid_conversion_surface', 'unknown surface is rejected');
select throws_ok($$select public.open_conversion_session_v2(
  (select id from public.conversion_schemas where name = 'Renderer proof'),
  '00000000-0000-4000-8000-000000000099', 'inline'
)$$, 'P0002', 'schema_not_published', 'stale version cannot open');
select lives_ok($$select public.open_conversion_session_v2(
  (select id from public.conversion_schemas where name = 'Renderer proof'),
  (select published_version_id from public.conversion_schemas where name = 'Renderer proof'), 'chat'
)$$, 'chat opens');
select lives_ok($$select public.open_conversion_session_v2(
  (select id from public.conversion_schemas where name = 'Renderer proof'),
  (select published_version_id from public.conversion_schemas where name = 'Renderer proof'), 'inline'
)$$, 'inline opens');
select lives_ok($$select public.open_conversion_session_v2(
  (select id from public.conversion_schemas where name = 'Renderer proof'),
  (select published_version_id from public.conversion_schemas where name = 'Renderer proof'), 'modal'
)$$, 'modal opens');
select lives_ok($$select public.open_conversion_session_v2(
  (select id from public.conversion_schemas where name = 'Renderer proof'),
  (select published_version_id from public.conversion_schemas where name = 'Renderer proof'), 'standalone'
)$$, 'standalone opens');
select is((select count(distinct surface) from public.conversion_sessions where schema_id =
  (select id from public.conversion_schemas where name = 'Renderer proof')), 4::bigint,
  'all four surfaces are stored distinctly');

-- P2.3: email is critical, so the visitor confirms it before completion.
do $$
declare s record;
begin
  for s in select id from public.conversion_sessions where schema_id =
    (select id from public.conversion_schemas where name = 'Renderer proof') loop
    perform public.save_conversion_session_fields(s.id,
      '[{"fieldId":"email","value":"same@example.test","source":"visitor_form","confidence":1,"status":"provided"}]');
    perform public.confirm_conversion_session_field(s.id, 'email', '"same@example.test"');
  end loop;
end;
$$;

select lives_ok($$select public.complete_conversion_session(
  (select id from public.conversion_sessions where surface = 'chat' order by created_at desc limit 1),
  '{"email":"same@example.test","consent":true}',
  '[{"fieldId":"consent","purpose":"contact","textVersion":"v1","acceptedAt":"2026-11-30T10:00:00Z","source":"chat"}]'
)$$, 'chat completes');
select lives_ok($$select public.complete_conversion_session(
  (select id from public.conversion_sessions where surface = 'inline' order by created_at desc limit 1),
  '{"email":"same@example.test","consent":true}',
  '[{"fieldId":"consent","purpose":"contact","textVersion":"v1","acceptedAt":"2026-11-30T10:00:00Z","source":"inline"}]'
)$$, 'inline completes');
select lives_ok($$select public.complete_conversion_session(
  (select id from public.conversion_sessions where surface = 'modal' order by created_at desc limit 1),
  '{"email":"same@example.test","consent":true}',
  '[{"fieldId":"consent","purpose":"contact","textVersion":"v1","acceptedAt":"2026-11-30T10:00:00Z","source":"modal"}]'
)$$, 'modal completes');
select lives_ok($$select public.complete_conversion_session(
  (select id from public.conversion_sessions where surface = 'standalone' order by created_at desc limit 1),
  '{"email":"same@example.test","consent":true}',
  '[{"fieldId":"consent","purpose":"contact","textVersion":"v1","acceptedAt":"2026-11-30T10:00:00Z","source":"standalone"}]'
)$$, 'standalone completes');
select is((select count(*) from public.conversion_completion_events where schema_id =
  (select id from public.conversion_schemas where name = 'Renderer proof')), 4::bigint,
  'one completion event is appended per surface');
select ok((select bool_and(status = 'submitted' and answers = '{"email":"same@example.test","consent":true}'::jsonb
  and jsonb_array_length(consent_receipts) = 1) from public.conversion_sessions where schema_id =
  (select id from public.conversion_schemas where name = 'Renderer proof')),
  'validated answers and consent receipts are stored without loss');
select throws_ok($$select public.complete_conversion_session(
  (select id from public.conversion_sessions where surface = 'chat' order by created_at desc limit 1),
  '{}', '[]'
)$$, '40001', 'conversion_session_conflict', 'completion is idempotent');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000714"}';
select is((select count(*) from public.conversion_completion_events), 4::bigint,
  'same-tenant member reads surface analytics');
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000711"}';
select is_empty($$select id from public.conversion_completion_events$$,
  'another tenant cannot read completion analytics');
set local role anon;
select throws_ok($$select id from public.conversion_completion_events$$, '42501',
  'permission denied for table conversion_completion_events', 'anon is denied by grants');

select * from finish();
rollback;
