begin;
\ir _support/seed_baseline.psql
select plan(27);

insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after, refreshed_at)
values
  ('a4444444-0000-4000-8000-000000000723', 'a4444444-4444-4444-8444-444444444444', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('b1111111-0000-4000-8000-000000000723', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update set not_after = excluded.not_after, user_id = excluded.user_id;

insert into public.visitor_identities (id, organization_id, site_id, secret_hash) values
  ('a0000000-0000-4000-8000-000000000723', 'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000101', repeat('p', 43)),
  ('b0000000-0000-4000-8000-000000000723', 'b0000000-0000-4000-8000-000000000001',
   'b0000000-0000-4000-8000-000000000101', repeat('q', 43));
insert into public.conversations (id, organization_id, site_id, visitor_id) values
  ('a0000000-0000-4000-8000-000000000724', 'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000000723'),
  ('b0000000-0000-4000-8000-000000000724', 'b0000000-0000-4000-8000-000000000001',
   'b0000000-0000-4000-8000-000000000101', 'b0000000-0000-4000-8000-000000000723');

select ok((select relrowsecurity from pg_class where oid = 'public.conversion_session_fields'::regclass),
  'field store has RLS');
select ok(not has_table_privilege('anon', 'public.conversion_session_fields', 'select'),
  'anon cannot read field store');
select ok(has_table_privilege('authenticated', 'public.conversion_session_fields', 'select')
  and not has_table_privilege('authenticated', 'public.conversion_session_fields', 'insert,update,delete'),
  'members read field states but cannot forge them');
select ok(not has_function_privilege('authenticated', 'public.save_conversion_session_fields(uuid,jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.confirm_conversion_session_field(uuid,text,jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.link_conversion_session_conversation(uuid,uuid)', 'execute')
  and has_function_privilege('service_role', 'public.save_conversion_session_fields(uuid,jsonb)', 'execute')
  and has_function_privilege('service_role', 'public.confirm_conversion_session_field(uuid,text,jsonb)', 'execute')
  and has_function_privilege('service_role', 'public.link_conversion_session_conversation(uuid,uuid)', 'execute'),
  'field store mutations are service-only');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000723"}';
select lives_ok($$select public.save_conversion_schema_draft(
  'a0000000-0000-4000-8000-000000000101', null, null, 'Prefill proof',
  '{"contractVersion":1,"title":"Project","steps":[{"id":"step_one","title":"Project","fieldIds":["full_name","work_email","phone","budget","start_date","consent"]}],"fields":[{"id":"full_name","type":"text","label":"Full name","required":true},{"id":"work_email","type":"email","label":"Work email","required":true},{"id":"phone","type":"phone","label":"Phone","required":false},{"id":"budget","type":"number","label":"Budget","required":false},{"id":"start_date","type":"date","label":"Start date","required":false},{"id":"consent","type":"consent","label":"Permission","required":true,"consent":{"purpose":"contact","text":"I agree","textVersion":"v1"}}],"successAction":{"type":"message","message":"Thanks"}}'::jsonb
)$$, 'editor creates prefill schema');
select lives_ok($$select public.publish_conversion_schema_version(
  (select id from public.conversion_schemas where name = 'Prefill proof'),
  (select draft_version_id from public.conversion_schemas where name = 'Prefill proof')
)$$, 'editor publishes prefill schema');

reset role;
select is(private_ids, array['work_email', 'phone', 'budget', 'start_date'],
  'email, phone, budget and date are critical; text is not')
from (select private.conversion_critical_field_ids(definition) as private_ids
  from public.conversion_schema_versions where id =
  (select published_version_id from public.conversion_schemas where name = 'Prefill proof')) critical;
set local role service_role;
select lives_ok($$select public.open_conversion_session_v2(
  (select id from public.conversion_schemas where name = 'Prefill proof'),
  (select published_version_id from public.conversion_schemas where name = 'Prefill proof'), 'chat'
)$$, 'chat session opens');
select throws_ok($$select public.link_conversion_session_conversation(
  (select id from public.conversion_sessions where schema_id = (select id from public.conversion_schemas where name = 'Prefill proof')),
  'b0000000-0000-4000-8000-000000000724')$$,
  '42501', 'conversion_link_denied', 'another tenant conversation cannot be linked');
select lives_ok($$select public.link_conversion_session_conversation(
  (select id from public.conversion_sessions where schema_id = (select id from public.conversion_schemas where name = 'Prefill proof')),
  'a0000000-0000-4000-8000-000000000724')$$, 'same-site conversation links');
select is((select conversation_id from public.conversion_sessions where schema_id =
  (select id from public.conversion_schemas where name = 'Prefill proof')),
  'a0000000-0000-4000-8000-000000000724'::uuid, 'link is stored');
select lives_ok($$select public.save_conversion_session_fields(
  (select id from public.conversion_sessions where schema_id = (select id from public.conversion_schemas where name = 'Prefill proof')),
  '[{"fieldId":"work_email","value":"ada@example.test","source":"conversation_rule","confidence":0.95,"status":"suggested"},
    {"fieldId":"full_name","value":"Ada Lovelace","source":"conversation_rule","confidence":0.7,"status":"suggested"},
    {"fieldId":"budget","value":50000,"source":"conversation_rule","confidence":0.4,"status":"suggested"}]')$$,
  'suggestions are stored with source and confidence');
select throws_ok($$select public.save_conversion_session_fields(
  (select id from public.conversion_sessions where schema_id = (select id from public.conversion_schemas where name = 'Prefill proof')),
  '[{"fieldId":"work_email","value":"ada@example.test","source":"visitor_form","confidence":1,"status":"confirmed"}]')$$,
  '22023', 'invalid_conversion_fields', 'saving cannot mark a value confirmed');
select throws_ok($$select public.save_conversion_session_fields(
  (select id from public.conversion_sessions where schema_id = (select id from public.conversion_schemas where name = 'Prefill proof')),
  '[{"fieldId":"consent","value":true,"source":"conversation_rule","confidence":1,"status":"suggested"}]')$$,
  '22023', 'invalid_conversion_fields', 'consent is never prefilled');
select is((select public.confirm_conversion_session_field(
  (select id from public.conversion_sessions where schema_id = (select id from public.conversion_schemas where name = 'Prefill proof')),
  'work_email', '"ada@example.test"')), false, 'an unreviewed suggestion cannot be confirmed');
select lives_ok($$select public.save_conversion_session_fields(
  (select id from public.conversion_sessions where schema_id = (select id from public.conversion_schemas where name = 'Prefill proof')),
  '[{"fieldId":"work_email","value":"ada@example.test","source":"conversation_rule","confidence":0.95,"status":"provided"}]')$$,
  'visitor accepts the suggestion');
select is((select public.confirm_conversion_session_field(
  (select id from public.conversion_sessions where schema_id = (select id from public.conversion_schemas where name = 'Prefill proof')),
  'work_email', '"other@example.test"')), false, 'a different value does not confirm');
select is((select public.confirm_conversion_session_field(
  (select id from public.conversion_sessions where schema_id = (select id from public.conversion_schemas where name = 'Prefill proof')),
  'work_email', '"ada@example.test"')), true, 'the shown value is confirmed');
select lives_ok($$select public.save_conversion_session_fields(
  (select id from public.conversion_sessions where schema_id = (select id from public.conversion_schemas where name = 'Prefill proof')),
  '[{"fieldId":"work_email","value":"new@example.test","source":"visitor_form","confidence":1,"status":"provided"}]')$$,
  'visitor changes the answer');
select ok((select status = 'provided' and confirmed_at is null from public.conversion_session_fields
  where field_id = 'work_email' and session_id = (select id from public.conversion_sessions where schema_id =
  (select id from public.conversion_schemas where name = 'Prefill proof'))), 'a changed value loses its confirmation');
select throws_ok($$select public.complete_conversion_session(
  (select id from public.conversion_sessions where schema_id = (select id from public.conversion_schemas where name = 'Prefill proof')),
  '{"full_name":"Ada Lovelace","work_email":"new@example.test","consent":true}', '[]')$$,
  '23514', 'conversion_field_unconfirmed', 'an unconfirmed critical value is never stored');
select lives_ok($$select public.confirm_conversion_session_field(
  (select id from public.conversion_sessions where schema_id = (select id from public.conversion_schemas where name = 'Prefill proof')),
  'work_email', '"new@example.test"')$$, 'visitor confirms the changed email');
select lives_ok($$select public.complete_conversion_session(
  (select id from public.conversion_sessions where schema_id = (select id from public.conversion_schemas where name = 'Prefill proof')),
  '{"full_name":"Ada Lovelace","work_email":"new@example.test","consent":true}',
  '[{"fieldId":"consent","purpose":"contact","textVersion":"v1","acceptedAt":"2026-12-01T10:00:00Z","source":"chat"}]')$$,
  'confirmed critical values complete; non-critical text needs no confirmation');
select throws_ok($$select public.save_conversion_session_fields(
  (select id from public.conversion_sessions where schema_id = (select id from public.conversion_schemas where name = 'Prefill proof')),
  '[{"fieldId":"full_name","value":"Late","source":"visitor_form","confidence":1,"status":"provided"}]')$$,
  '40001', 'conversion_session_conflict', 'a submitted session is frozen');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000723"}';
select is((select count(*) from public.conversion_session_fields), 3::bigint,
  'same-tenant member reads field states');
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000723"}';
select is_empty($$select field_id from public.conversion_session_fields$$,
  'another tenant cannot read field states');
set local role anon;
select throws_ok($$select field_id from public.conversion_session_fields$$, '42501',
  'permission denied for table conversion_session_fields', 'anon is denied by grants');

select * from finish();
rollback;
