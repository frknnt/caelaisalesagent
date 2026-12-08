begin;
\ir _support/seed_baseline.psql
select plan(30);

insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after, refreshed_at)
values
  ('a4444444-0000-4000-8000-000000000925', 'a4444444-4444-4444-8444-444444444444', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a2222222-0000-4000-8000-000000000925', 'a2222222-2222-4222-8222-222222222222', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('b1111111-0000-4000-8000-000000000925', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update set not_after = excluded.not_after, user_id = excluded.user_id;

insert into public.conversion_schemas (id, organization_id, site_id, name, created_by)
values ('a0000000-0000-4000-8000-000000000901', 'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', 'P2.5 form', 'a4444444-4444-4444-8444-444444444444');
insert into public.conversion_schema_versions
  (id, schema_id, organization_id, site_id, version_number, state, definition, created_by, published_at)
values ('a0000000-0000-4000-8000-000000000902', 'a0000000-0000-4000-8000-000000000901',
  'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 1, 'published',
  '{"contractVersion":1,"title":"Result form","steps":[{"id":"one","title":"One","fieldIds":["primary_goal"]}],"fields":[{"id":"primary_goal","type":"text","label":"Goal","required":true}],"successAction":{"type":"message","message":"Done"}}',
  'a4444444-4444-4444-8444-444444444444', now());
update public.conversion_schemas set published_version_id = 'a0000000-0000-4000-8000-000000000902' where id = 'a0000000-0000-4000-8000-000000000901';
insert into public.conversion_sessions
  (id, schema_id, schema_version_id, organization_id, site_id, status, surface, answers, consent_receipts, submitted_at)
values ('a0000000-0000-4000-8000-000000000903', 'a0000000-0000-4000-8000-000000000901',
  'a0000000-0000-4000-8000-000000000902', 'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', 'submitted', 'standalone', '{"primary_goal":"More qualified conversations"}', '[]', now());

select ok((select bool_and(relrowsecurity) from pg_class where oid in (
  'public.result_templates'::regclass, 'public.result_template_versions'::regclass,
  'public.instant_results'::regclass, 'public.instant_result_shares'::regclass,
  'public.instant_result_deliveries'::regclass)), 'RLS is enabled on every P2.5 table');
select ok(not has_table_privilege('anon', 'public.result_templates', 'select,insert,update,delete')
  and not has_table_privilege('anon', 'public.instant_results', 'select,insert,update,delete'), 'anon has no table access');
select ok(has_table_privilege('authenticated', 'public.result_templates', 'select')
  and not has_table_privilege('authenticated', 'public.result_templates', 'insert,update,delete'), 'authenticated has read-only aggregate access');
select ok(not has_function_privilege('authenticated', 'public.create_instant_result(uuid,text,jsonb,jsonb,text,jsonb,jsonb,text,text)', 'execute')
  and has_function_privilege('service_role', 'public.create_instant_result(uuid,text,jsonb,jsonb,text,jsonb,jsonb,text,text)', 'execute'), 'result creation is service-only');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000925"}';
select lives_ok($$select public.save_result_template_draft(
  'a0000000-0000-4000-8000-000000000101', null, null, 'agency-readiness', 'Agency readiness', 'agency_consulting',
  '{"contractVersion":1,"vertical":"agency_consulting","title":"Growth readiness","description":"Safe snapshot","inputs":[{"key":"primary_goal","label":"Primary goal","required":true,"maxLength":120},{"key":"constraint","label":"Constraint","required":false,"maxLength":120}],"sections":[{"id":"snapshot","title":"Snapshot"},{"id":"next","title":"Next"}],"disclaimer":"Informational only; no outcome is promised."}'
)$$, 'editor creates a result template draft');
select is((select count(*) from public.result_templates), 1::bigint, 'template aggregate is stored');
select is((select state from public.result_template_versions), 'draft', 'draft is not implicitly published');
select throws_ok($$select public.save_result_template_draft(
  'a0000000-0000-4000-8000-000000000101', null, null, 'bad-template', 'Bad', 'agency_consulting', '{}'
)$$, '22023', 'invalid_result_template', 'malformed template is rejected');
select lives_ok($$select public.publish_result_template_version(
  (select id from public.result_templates where template_key = 'agency-readiness'),
  (select id from public.result_template_versions where state = 'draft')
)$$, 'editor explicitly publishes the reviewed draft');
select is((select state from public.result_template_versions), 'published', 'published version is immutable snapshot');
select lives_ok($$insert into public.widget_triggers(
  organization_id, site_id, name, kind, cta_text, result_template_key
) values (
  'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101',
  'P2.5 kebab mapping', 'page', 'See result', 'agency-readiness'
)$$, 'P2.4 mapping accepts the published P2.5 kebab-case key');

set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000925"}';
select is((select count(*) from public.result_templates), 1::bigint, 'viewer reads own tenant templates');
select throws_ok($$select public.save_result_template_draft(
  'a0000000-0000-4000-8000-000000000101', null, null, 'viewer-template', 'Viewer', 'education',
  '{"contractVersion":1,"vertical":"education","title":"Learning","description":"Safe","inputs":[{"key":"goal","label":"Goal","required":true,"maxLength":10},{"key":"level","label":"Level","required":true,"maxLength":10}],"sections":[{"id":"a1","title":"One"},{"id":"a2","title":"Two"}],"disclaimer":"Informational result only."}'
)$$, '42501', 'permission_denied', 'viewer cannot create templates');

set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000925"}';
select is_empty($$select id from public.result_templates$$, 'another tenant sees no templates');
select is_empty($$select id from public.instant_results$$, 'another tenant sees no results');
reset role;

set local role service_role;
select public.create_instant_result(
  'a0000000-0000-4000-8000-000000000903', 'agency-readiness', '{"primary_goal":"More qualified conversations"}',
  '[{"id":"snapshot","title":"Snapshot","body":"Bounded","items":["Goal supplied"]}]',
  'A deterministic bounded narrative.', '["No values inferred"]',
  '[{"label":"Answers supplied in this session","kind":"visitor"}]',
  'Informational only; no outcome is promised.', repeat('a', 64)) as result_id \gset
select ok(:'result_id'::uuid is not null, 'service creates a session-linked result');
select is((select session_id from public.instant_results where id = :'result_id'),
  'a0000000-0000-4000-8000-000000000903'::uuid, 'result keeps its conversion session');
select is((select count(*) from public.instant_results), 1::bigint, 'one result exists');
select lives_ok($$select public.create_instant_result(
  'a0000000-0000-4000-8000-000000000903', 'agency-readiness', '{"primary_goal":"Changed"}',
  '[]', 'Changed', '[]', '[]', 'Changed disclaimer', repeat('b', 64)
)$$, 'same session and template is idempotent');
select is((select count(*) from public.instant_results), 1::bigint, 'idempotent retry creates no duplicate');
select is((select ai_narrative from public.instant_results where id = :'result_id'),
  'A deterministic bounded narrative.', 'idempotent retry does not rewrite immutable result');
select throws_ok($$select public.create_instant_result(
  gen_random_uuid(), 'agency-readiness', '{}', '[]', 'No', '[]', '[]', 'No disclaimer', repeat('c', 64)
)$$, 'P0002', 'session_not_available', 'unknown session is refused');

select throws_ok(format($sql$insert into public.instant_result_deliveries(
  result_id, organization_id, site_id, channel, recipient_hash
) values (%L, 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'email', repeat('d', 64))$sql$, :'result_id'),
  '23514', null, 'email delivery needs complete consent evidence');
select lives_ok(format($sql$insert into public.instant_result_deliveries(
  result_id, organization_id, site_id, channel, recipient_hash, consent_purpose,
  consent_text_version, consented_at, consent_source
) values (%L, 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101',
  'email', repeat('d', 64), 'requested_result_email', 'v1', now(), 'instant_result')$sql$, :'result_id'),
  'explicit transactional email consent is stored without the address');
select is((select recipient_hash from public.instant_result_deliveries limit 1), repeat('d', 64), 'only recipient hash is stored');
select lives_ok(format($sql$insert into public.instant_result_shares(
  result_id, organization_id, site_id, token_hash, expires_at
) values (%L, 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', repeat('e', 64), now() + interval '7 days')$sql$, :'result_id'),
  'opaque hashed share token is stored');

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000925"}';
select is((select count(*) from public.instant_results), 1::bigint, 'tenant viewer reads the linked result');
select is((select count(*) from public.instant_result_shares), 1::bigint, 'tenant viewer reads delivery evidence');
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000925"}';
select is_empty($$select id from public.instant_result_deliveries$$, 'another tenant cannot read delivery evidence');
reset role;
set local role anon;
select throws_ok($$select id from public.instant_results$$, '42501',
  'permission denied for table instant_results', 'anon cannot enumerate results');

select * from finish();
rollback;
