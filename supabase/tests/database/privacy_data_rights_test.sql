begin;
\ir _support/seed_baseline.psql
select plan(117);

-- Fixture ids --------------------------------------------------------------------
-- Org A site A: subject visitor V1 (chat + form + lead chain), control visitor V2,
-- standalone form S2 found by phone, old visitor V4 for retention.
-- Org B: visitor V3 with the same e-mail in its chat (must survive).

insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after, refreshed_at)
values
  ('a1111111-0000-4000-8000-000000003401', 'a1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a2222222-0000-4000-8000-000000003401', 'a2222222-2222-4222-8222-222222222222', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a3333333-0000-4000-8000-000000003401', 'a3333333-3333-4333-8333-333333333333', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('b1111111-0000-4000-8000-000000003401', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update set not_after = excluded.not_after, user_id = excluded.user_id;

insert into public.site_keys (id, organization_id, site_id, public_key, environment) values
  ('a0000000-0000-4000-8000-000000003501', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'cael_pk_a0000000000000000000000000003501', 'production'),
  ('b0000000-0000-4000-8000-000000003501', 'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101', 'cael_pk_b0000000000000000000000000003501', 'production');

insert into public.widget_sessions (id, organization_id, site_id, site_key_id, bootstrap_id, origin, expires_at, page_context) values
  ('a0000000-0000-4000-8000-000000003511', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000003501', gen_random_uuid(), 'https://a.example.test', now() + interval '30 minutes', '{"path":"/pricing"}'),
  ('a0000000-0000-4000-8000-000000003512', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000003501', gen_random_uuid(), 'https://a.example.test', now() + interval '30 minutes', null),
  ('b0000000-0000-4000-8000-000000003511', 'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101', 'b0000000-0000-4000-8000-000000003501', gen_random_uuid(), 'https://b.example.test', now() + interval '30 minutes', null);

insert into public.visitor_identities (id, organization_id, site_id, secret_hash) values
  ('a0000000-0000-4000-8000-000000003521', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', repeat('1', 43)),
  ('a0000000-0000-4000-8000-000000003522', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', repeat('2', 43)),
  ('b0000000-0000-4000-8000-000000003521', 'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101', repeat('3', 43));

insert into public.visitor_sessions (organization_id, site_id, widget_session_id, visitor_id, resumed) values
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000003511', 'a0000000-0000-4000-8000-000000003521', false),
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000003512', 'a0000000-0000-4000-8000-000000003522', false),
  ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101', 'b0000000-0000-4000-8000-000000003511', 'b0000000-0000-4000-8000-000000003521', false);

insert into public.visitor_consents (organization_id, site_id, visitor_id, purpose, granted, text_version, source) values
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000003521', 'conversation_memory', true, 'memory-2026-11-26', 'widget');

insert into public.conversations (id, organization_id, site_id, visitor_id, visitor_message_count, summary, lead_context) values
  ('a0000000-0000-4000-8000-000000003531', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000003521', 1, 'Asked for pricing.', '{"source":"pricing-page"}'),
  ('a0000000-0000-4000-8000-000000003532', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000003522', 1, null, '{}'),
  ('b0000000-0000-4000-8000-000000003531', 'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101', 'b0000000-0000-4000-8000-000000003521', 1, null, '{}');

insert into public.messages (organization_id, conversation_id, role, sender_type, client_message_id, body) values
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000003531', 'visitor', 'visitor', gen_random_uuid(), 'Bana ayse@example.test adresinden ulasin.'),
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000003532', 'visitor', 'visitor', gen_random_uuid(), 'Fiyat nedir?'),
  ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000003531', 'visitor', 'visitor', gen_random_uuid(), 'Ben de ayse@example.test');
insert into public.messages (organization_id, conversation_id, role, sender_type, author_user_id, body)
values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000003531', 'assistant', 'human', 'a1111111-1111-4111-8111-111111111111', 'Tesekkurler.');

insert into public.conversation_notes (organization_id, conversation_id, author_user_id, body)
values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000003531', 'a1111111-1111-4111-8111-111111111111', 'Call back tomorrow.');

-- Form chain: S1 is linked to the subject's chat, S2 stands alone (phone only).
insert into public.conversion_schemas (id, organization_id, site_id, name, created_by)
values ('a0000000-0000-4000-8000-000000003541', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'P3.4 form', 'a1111111-1111-4111-8111-111111111111');
insert into public.conversion_schema_versions (id, schema_id, organization_id, site_id, version_number, state, definition, created_by, published_at)
values ('a0000000-0000-4000-8000-000000003542', 'a0000000-0000-4000-8000-000000003541', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 1, 'published',
  '{"contractVersion":1,"title":"Contact","steps":[{"id":"one","title":"One","fieldIds":["email"]}],"fields":[{"id":"email","type":"email","label":"E-mail","required":true}],"successAction":{"type":"message","message":"Done"}}',
  'a1111111-1111-4111-8111-111111111111', now());
insert into public.conversion_sessions (id, schema_id, schema_version_id, organization_id, site_id, status, surface, answers, consent_receipts, submitted_at, conversation_id) values
  ('a0000000-0000-4000-8000-000000003543', 'a0000000-0000-4000-8000-000000003541', 'a0000000-0000-4000-8000-000000003542', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'submitted', 'chat',
    '{"email":"ayse@example.test"}', '[{"fieldId":"kvkk","purpose":"marketing","textVersion":"mkt-v1","acceptedAt":"2026-12-01T10:00:00Z","source":"chat"}]', now(), 'a0000000-0000-4000-8000-000000003531'),
  ('a0000000-0000-4000-8000-000000003544', 'a0000000-0000-4000-8000-000000003541', 'a0000000-0000-4000-8000-000000003542', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'submitted', 'standalone',
    '{"phone":"+90 (532) 111 22 33"}', '[]', now(), null);
insert into public.conversion_session_fields (session_id, organization_id, site_id, field_id, value, source, confidence, status)
values ('a0000000-0000-4000-8000-000000003543', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'email', '"ayse@example.test"', 'visitor_form', 1, 'provided');
insert into public.conversion_completion_events (session_id, schema_id, schema_version_id, organization_id, site_id, surface)
values ('a0000000-0000-4000-8000-000000003543', 'a0000000-0000-4000-8000-000000003541', 'a0000000-0000-4000-8000-000000003542', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'chat');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000003401"}';
select public.save_result_template_draft(
  'a0000000-0000-4000-8000-000000000101', null, null, 'agency-readiness', 'Agency readiness', 'agency_consulting',
  '{"contractVersion":1,"vertical":"agency_consulting","title":"Growth readiness","description":"Safe snapshot","inputs":[{"key":"primary_goal","label":"Primary goal","required":true,"maxLength":120},{"key":"constraint","label":"Constraint","required":false,"maxLength":120}],"sections":[{"id":"snapshot","title":"Snapshot"},{"id":"next","title":"Next"}],"disclaimer":"Informational only; no outcome is promised."}'
) \gset tpl_
select public.publish_result_template_version(
  (select id from public.result_templates where template_key = 'agency-readiness' and site_id = 'a0000000-0000-4000-8000-000000000101'),
  (select id from public.result_template_versions v where v.state = 'draft' and v.site_id = 'a0000000-0000-4000-8000-000000000101' limit 1)) \gset pub_
reset role;

set local role service_role;
select public.create_instant_result(
  'a0000000-0000-4000-8000-000000003543', 'agency-readiness', '{"primary_goal":"More leads"}',
  '[{"id":"snapshot","title":"Snapshot","body":"Bounded","items":["Goal supplied"]}]',
  'Narrative.', '["None"]', '[{"label":"Answers","kind":"visitor"}]', 'Informational only.', repeat('a', 64)) as result_id \gset
select public.ensure_default_qualification_rubric(
  'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101') as rubric_version_id \gset
select public.record_lead_qualification(
  'a0000000-0000-4000-8000-000000003531', :'rubric_version_id', repeat('3', 64), 80, 'qualified',
  '["QUAL_NEED_CAPTURED"]', '[]',
  '{"need":"Pricing","budget":"Approved","timeline":"This month","authority":"Owner","objections":[],"source":"pricing-page","consent":{"marketing":false,"purposes":[],"receipts":[]}}',
  'Subject lead.', 'human', '["human","booking"]') as qualification_id \gset
reset role;

insert into public.instant_result_deliveries (result_id, organization_id, site_id, channel, recipient_hash, consent_purpose, consent_text_version, consented_at, consent_source)
values (:'result_id', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'email', repeat('d', 64), 'requested_result_email', 'v1', now(), 'instant_result');
insert into public.instant_result_shares (result_id, organization_id, site_id, token_hash, expires_at)
values (:'result_id', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', repeat('e', 64), now() + interval '7 days');
insert into public.lead_route_decisions (organization_id, site_id, qualification_id, route, idempotency_key, requested_by)
values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', :'qualification_id', 'human', 'p34-route-key-000001', 'a1111111-1111-4111-8111-111111111111');
insert into public.connector_configs (id, organization_id, kind, name, endpoint_url, vault_secret_id)
values ('a0000000-0000-4000-8000-000000003551', 'a0000000-0000-4000-8000-000000000001', 'generic_crm', 'P3.4 CRM', 'https://crm.example.test/', vault.create_secret('p34-test-secret-value'));
insert into public.connector_jobs (id, organization_id, connector_config_id, qualification_id, operation, idempotency_key, payload, payload_hash, status)
values ('a0000000-0000-4000-8000-000000003552', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000003551', :'qualification_id', 'crm_upsert', 'p34-job-key-0000001', '{"email":"ayse@example.test"}', repeat('f', 64), 'completed');
insert into public.connector_runs (organization_id, job_id, attempt, outcome, duration_ms, external_id)
values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000003552', 1, 'completed', 12, 'crm-ayse');
insert into public.external_lead_links (organization_id, connector_config_id, qualification_id, target_kind, external_id, source)
values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000003551', :'qualification_id', 'generic_crm', 'crm-ayse', 'pricing-page');
insert into public.external_appointments (organization_id, connector_config_id, qualification_id, job_id, slot_id, starts_at, external_id)
values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000003551', :'qualification_id', 'a0000000-0000-4000-8000-000000003552', 'slot-1', now() + interval '2 days', 'cal-ayse');

insert into public.analytics_events (id, organization_id, site_id, event_type, session_id, lead_id, surface, payload_hash, occurred_at) values
  (gen_random_uuid(), 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'view', 'a0000000-0000-4000-8000-000000003511', null, 'chat', repeat('0', 64), now()),
  (gen_random_uuid(), 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'lead', 'a0000000-0000-4000-8000-000000003511', :'qualification_id', 'chat', repeat('1', 64), now()),
  (gen_random_uuid(), 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'view', 'a0000000-0000-4000-8000-000000003512', null, 'chat', repeat('2', 64), now());

-- Grants and RLS -------------------------------------------------------------------

select ok((select bool_and(relrowsecurity) from pg_class where oid in (
  'public.data_subject_requests'::regclass, 'public.data_subject_export_links'::regclass,
  'public.retention_policies'::regclass, 'public.retention_runs'::regclass,
  'public.support_access_grants'::regclass)), 'RLS is enabled on every P3.4 public table');
select ok(not has_table_privilege('anon', 'public.data_subject_requests', 'select,insert,update,delete')
  and not has_table_privilege('anon', 'public.data_subject_export_links', 'select,insert,update,delete')
  and not has_table_privilege('anon', 'public.retention_policies', 'select,insert,update,delete')
  and not has_table_privilege('anon', 'public.support_access_grants', 'select,insert,update,delete'),
  'anon has no access to P3.4 tables');
select ok(not has_table_privilege('authenticated', 'public.data_subject_requests', 'insert,update,delete')
  and not has_table_privilege('authenticated', 'public.retention_policies', 'insert,update,delete')
  and not has_table_privilege('authenticated', 'public.retention_runs', 'insert,update,delete')
  and not has_table_privilege('authenticated', 'public.support_access_grants', 'insert,update,delete'),
  'authenticated writes only through the checked functions');
select ok(not has_column_privilege('authenticated', 'public.data_subject_export_links', 'token_hash', 'select')
  and not has_column_privilege('service_role', 'public.data_subject_export_links', 'token_hash', 'select'),
  'no API role reads the export token hash');
select ok(not has_function_privilege('authenticated', 'public.run_retention(text,timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.run_retention(text,timestamptz)', 'execute')
  and has_function_privilege('service_role', 'public.run_retention(text,timestamptz)', 'execute'),
  'retention job is service-only');
select ok(not has_function_privilege('authenticated', 'public.consume_data_subject_export_link(text)', 'execute')
  and not has_function_privilege('anon', 'public.consume_data_subject_export_link(text)', 'execute'),
  'export download runs only through the server');
select ok(not has_function_privilege('anon', 'public.create_data_subject_request(uuid,text,text,uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.create_data_subject_request(uuid,text,text,uuid)', 'execute'),
  'requests are created by a signed-in officer, not anon or the service role');
select ok(not has_function_privilege('authenticated', 'private.erase_subjects(uuid,uuid[],uuid[],uuid[])', 'execute')
  and not has_function_privilege('service_role', 'private.erase_subjects(uuid,uuid[],uuid[],uuid[])', 'execute'),
  'the raw erase function has no API grant');
select ok(not has_table_privilege('authenticated', 'private.platform_support_staff', 'select')
  and not has_table_privilege('service_role', 'private.platform_support_staff', 'insert'),
  'support staff list is operator-managed');

-- Inventory guard: a public table that links to a visitor, a conversation, a form
-- session or a lead must be listed with its erasure rule.
select is_empty($$
  select distinct c.table_name
  from information_schema.columns c
  join information_schema.tables t
    on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
  where c.table_schema = 'public'
    and c.column_name in ('visitor_id', 'conversation_id', 'widget_session_id', 'qualification_id', 'result_id', 'job_id')
    and c.table_name not in (select table_name from private.personal_data_inventory)
  union
  select distinct con.conrelid::regclass::text
  from pg_constraint con
  where con.contype = 'f'
    and con.confrelid::regclass::text in (
      select table_name from private.personal_data_inventory where erasure = 'delete')
    and con.conrelid::regclass::text not in (select table_name from private.personal_data_inventory)
    and con.conrelid::regclass::text not like '%.%'
$$, 'every table holding subject data is in the personal data inventory');

select ok(exists (select 1 from private.personal_data_inventory where table_name = 'site_security_filters'),
  'blocked IP list of the security filters is in the personal data inventory');

-- Secret columns hold only hashes, vault ids or expiry times.
select is_empty($$
  select table_name || '.' || column_name from information_schema.columns
  where table_schema = 'public'
    and column_name ~ '(^|_)(secret|token|password|passwd|api_?key|credential)(_|$)'
    and column_name !~ '(_hash|_secret_id|_expires_at)$'
    -- A DNS challenge is published in a TXT record by design.
    and table_name || '.' || column_name <> 'domains.verification_token'
$$, 'no public column stores a secret in plain text');
select is_empty($$
  select table_name || '.' || column_name from information_schema.columns
  where table_schema = 'public' and column_name ~ '(email|phone)'
    and table_name || '.' || column_name not in (
      'organization_invitations.email', 'inbox_notification_outbox.recipient_email')
$$, 'only staff e-mail columns exist; visitor contacts never get their own column');
select ok((select bool_and(not public) from storage.buckets), 'every Storage bucket is private');

-- Role checks ----------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000003401"}';
select throws_ok($$select public.create_data_subject_request('a0000000-0000-4000-8000-000000000001', 'erasure', 'ayse@example.test', null)$$,
  '42501', 'privacy_officer_required', 'viewer cannot open a data subject request');
select throws_ok($$select * from public.consent_ledger('a0000000-0000-4000-8000-000000000001')$$,
  '42501', 'privacy_officer_required', 'viewer cannot read the consent ledger');
select throws_ok($$select public.set_retention_policy('a0000000-0000-4000-8000-000000000001', 30, 30, 32, 1, 365, 365)$$,
  '42501', 'privacy_officer_required', 'viewer cannot change retention');
select is((select count(*) from public.retention_policies), 0::bigint, 'no policy row before an officer sets one');

set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000003401"}';
select throws_ok($$select public.create_data_subject_request('a0000000-0000-4000-8000-000000000001', 'erasure', 'ayse@example.test', null)$$,
  '42501', 'privacy_officer_required', 'another tenant owner cannot open a request in tenant A');
select throws_ok($$select public.support_read_conversation('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000003531')$$,
  '42501', 'support_access_required', 'support cannot read without a grant');

-- Erasure by e-mail --------------------------------------------------------------

set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000003401"}';
select throws_ok($$select public.create_data_subject_request('a0000000-0000-4000-8000-000000000001', 'erasure', 'not a contact', null)$$,
  '22023', 'invalid_contact', 'free text is not a contact');
select throws_ok($$select public.create_data_subject_request('a0000000-0000-4000-8000-000000000001', 'erasure', null, null)$$,
  '22023', 'subject_required', 'a request needs a contact or a conversation');
select public.create_data_subject_request('a0000000-0000-4000-8000-000000000001', 'erasure', '  Ayse@Example.TEST ', null) as erase_request \gset
select ok(:'erase_request'::uuid is not null, 'owner opens an erasure request by e-mail');
select is((select subject_visitor_ids from public.data_subject_requests where id = :'erase_request'),
  array['a0000000-0000-4000-8000-000000003521'::uuid], 'the e-mail resolves to the subject visitor of tenant A only');
select is((select subject_conversion_session_ids from public.data_subject_requests where id = :'erase_request'),
  array['a0000000-0000-4000-8000-000000003543'::uuid], 'the e-mail resolves to the subject form');
select ok((select row_to_json(r)::text not like '%example.test%' from public.data_subject_requests r where id = :'erase_request'),
  'the request stores a hash, never the e-mail');
select is((select contact_hash from public.data_subject_requests where id = :'erase_request'),
  encode(sha256(convert_to('a0000000-0000-4000-8000-000000000001:ayse@example.test', 'UTF8')), 'hex'),
  'contact hash is tenant-keyed SHA-256 of the normalized e-mail');
select ok((select due_at - received_at = interval '30 days' from public.data_subject_requests where id = :'erase_request'),
  'the legal 30 day due date is set');
select throws_ok(format($$select public.complete_data_subject_erasure(%L)$$, :'erase_request'),
  '22023', 'request_not_verified', 'erasure waits for identity verification');
select throws_ok(format($$select public.verify_data_subject_request(%L, 'trust_me')$$, :'erase_request'),
  '22023', 'invalid_verification_method', 'only known verification methods');
select lives_ok(format($$select public.verify_data_subject_request(%L, 'email_confirmation')$$, :'erase_request'),
  'owner records the verification');

-- A remaining upload blocks completion until the server removed it via Storage.
reset role;
insert into storage.objects (bucket_id, name, owner_id)
values ('conversion-uploads', 'a0000000-0000-4000-8000-000000000001/a0000000-0000-4000-8000-000000000101/a0000000-0000-4000-8000-000000003543/cv.pdf', null);
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000003401"}';
select is((select count(*) from storage.objects where bucket_id = 'conversion-uploads'), 0::bigint,
  'Storage RLS: an owner cannot list visitor uploads directly');
select is((select count(*) from public.data_subject_storage_objects(:'erase_request')), 1::bigint,
  'the officer gets the subject upload list through the checked function');
select throws_ok(format($$select public.complete_data_subject_erasure(%L)$$, :'erase_request'),
  '55000', 'storage_objects_remaining', 'rows are not erased while uploads remain');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('conversion-uploads', 'a0000000-0000-4000-8000-000000000001/x/y/z.pdf')$$,
  '42501', null, 'Storage RLS: an owner cannot write into visitor uploads');
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000003401"}';
select throws_ok(format($$select * from public.data_subject_storage_objects(%L)$$, :'erase_request'),
  '42501', 'privacy_officer_required', 'another tenant cannot list the subject uploads');
reset role;
set local role anon;
select is((select count(*) from storage.objects), 0::bigint, 'Storage RLS: anon sees no object');
reset role;
set local storage.allow_delete_query = 'true';
delete from storage.objects where bucket_id = 'conversion-uploads';
select count(*) as analytics_before from public.analytics_events
where organization_id = 'a0000000-0000-4000-8000-000000000001' \gset

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000003401"}';
select public.complete_data_subject_erasure(:'erase_request') as erase_result \gset
select is((:'erase_result'::jsonb ->> 'visitor_identities')::int, 1, 'one visitor identity erased');
select is((:'erase_result'::jsonb ->> 'conversations')::int, 1, 'the subject conversation erased');
select is((:'erase_result'::jsonb ->> 'connector_jobs')::int, 1, 'the outbound CRM payload erased');
select is((select status from public.data_subject_requests where id = :'erase_request'), 'completed', 'request completed');
reset role;

-- Every identity and channel row of the subject is gone.
select is((select count(*) from public.visitor_identities where id = 'a0000000-0000-4000-8000-000000003521'), 0::bigint, 'identity: visitor deleted');
select is((select count(*) from public.visitor_sessions where visitor_id = 'a0000000-0000-4000-8000-000000003521'), 0::bigint, 'identity: visitor sessions deleted');
select is((select count(*) from public.widget_sessions where id = 'a0000000-0000-4000-8000-000000003511'), 0::bigint, 'identity: technical session and page context deleted');
select is((select count(*) from public.visitor_consents where visitor_id = 'a0000000-0000-4000-8000-000000003521'), 0::bigint, 'consent history of the subject deleted');
select is((select count(*) from public.conversations where id = 'a0000000-0000-4000-8000-000000003531'), 0::bigint, 'channel: conversation deleted');
select is((select count(*) from public.messages where conversation_id = 'a0000000-0000-4000-8000-000000003531'), 0::bigint, 'channel: messages deleted');
select is((select count(*) from public.conversation_notes where conversation_id = 'a0000000-0000-4000-8000-000000003531'), 0::bigint, 'channel: notes deleted');
select is((select count(*) from public.conversion_sessions where id = 'a0000000-0000-4000-8000-000000003543'), 0::bigint, 'channel: form answers deleted');
select is((select count(*) from public.conversion_session_fields where session_id = 'a0000000-0000-4000-8000-000000003543'), 0::bigint, 'channel: form fields deleted');
select is((select count(*) from public.conversion_completion_events where session_id = 'a0000000-0000-4000-8000-000000003543'), 0::bigint, 'channel: completion marker deleted');
select is((select count(*) from public.instant_results where id = :'result_id'), 0::bigint, 'channel: result deleted');
select is((select count(*) from public.instant_result_deliveries where result_id = :'result_id'), 0::bigint, 'channel: e-mail delivery deleted');
select is((select count(*) from public.instant_result_shares where result_id = :'result_id'), 0::bigint, 'channel: result share deleted');
select is((select count(*) from public.lead_qualifications where id = :'qualification_id'), 0::bigint, 'lead: qualification deleted');
select is((select count(*) from public.lead_route_decisions where qualification_id = :'qualification_id'), 0::bigint, 'lead: route decision deleted');
select is((select count(*) from public.connector_jobs where id = 'a0000000-0000-4000-8000-000000003552'), 0::bigint, 'lead: connector job deleted');
select is((select count(*) from public.connector_runs where job_id = 'a0000000-0000-4000-8000-000000003552'), 0::bigint, 'lead: connector runs deleted');
select is((select count(*) from public.external_lead_links where qualification_id = :'qualification_id'), 0::bigint, 'lead: external CRM link deleted');
select is((select count(*) from public.external_appointments where qualification_id = :'qualification_id'), 0::bigint, 'lead: appointment deleted');
select is((select count(*) from public.analytics_events where organization_id = 'a0000000-0000-4000-8000-000000000001'), :'analytics_before'::bigint, 'analytics counts are kept');
select is((select count(*) from public.analytics_events where session_id = 'a0000000-0000-4000-8000-000000003511' or lead_id = :'qualification_id'), 0::bigint,
  'analytics links to the subject session and lead are cut');
select is((select count(distinct session_id) from public.analytics_events where payload_hash in (repeat('0', 64), repeat('1', 64))), 1::bigint,
  'the anonymized journey stays one journey');
select is((select count(*) from public.conversations where id in ('a0000000-0000-4000-8000-000000003532', 'b0000000-0000-4000-8000-000000003531')), 2::bigint,
  'other visitor and the other tenant with the same e-mail are untouched');
select is((select count(*) from public.connector_configs where id = 'a0000000-0000-4000-8000-000000003551'), 1::bigint, 'tenant configuration is not personal data and stays');
select ok((select bool_and(private.is_safe_audit_metadata(metadata)) and bool_and(metadata::text not like '%example.test%')
  from public.audit_events where action like 'privacy.%'), 'privacy audit rows carry no contact data');
select is((select count(*) from public.audit_events where action = 'privacy.erasure_completed' and entity_id = :'erase_request'), 1::bigint,
  'erasure completion is audited');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000003401"}';
select is(public.complete_data_subject_erasure(:'erase_request'), :'erase_result'::jsonb, 'completing again returns the stored evidence');

-- Erasure by phone finds the standalone form.
select public.create_data_subject_request('a0000000-0000-4000-8000-000000000001', 'erasure', '0532 111 22 33', null) as phone_request \gset
select is((select count(*) from public.data_subject_requests where id = :'phone_request'), 1::bigint, 'phone request recorded');
select is((select subject_conversion_session_ids from public.data_subject_requests where id = :'phone_request'),
  '{}'::uuid[], 'a partial phone number does not match a different number');
select public.create_data_subject_request('a0000000-0000-4000-8000-000000000001', 'erasure', '+90 532 111 22 33', null) as phone_request2 \gset
select is((select subject_conversion_session_ids from public.data_subject_requests where id = :'phone_request2'),
  array['a0000000-0000-4000-8000-000000003544'::uuid], 'the full phone number resolves to the standalone form');
select lives_ok(format($$select public.verify_data_subject_request(%L, 'phone_confirmation')$$, :'phone_request2'), 'phone request verified');
select lives_ok(format($$select public.complete_data_subject_erasure(%L)$$, :'phone_request2'), 'phone request completed');
reset role;
select is((select count(*) from public.conversion_sessions where id = 'a0000000-0000-4000-8000-000000003544'), 0::bigint, 'standalone form erased');
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000003401"}';
select lives_ok(format($$select public.reject_data_subject_request(%L, 'duplicate_request')$$, :'phone_request'), 'a duplicate request is rejected with a reason code');

-- Access export and signed link ------------------------------------------------

select public.create_data_subject_request('a0000000-0000-4000-8000-000000000001', 'access_export', null, 'a0000000-0000-4000-8000-000000003532') as export_request \gset
select throws_ok(format($$select public.export_data_subject_request(%L)$$, :'export_request'),
  '22023', 'request_not_verified', 'export waits for verification');
select lives_ok(format($$select public.verify_data_subject_request(%L, 'account_owner')$$, :'export_request'), 'export request verified');
select public.export_data_subject_request(:'export_request') as export_doc \gset
select is(:'export_doc'::jsonb ->> 'format', 'cael.subject-export.v1', 'export has a versioned format');
select is(:'export_doc'::jsonb #>> '{conversations,0,messages,0,body}', 'Fiyat nedir?', 'export contains the subject messages');
select ok(:'export_doc'::jsonb::text not like '%' || repeat('2', 43) || '%', 'export leaves out the visitor secret hash');
select is((select status from public.data_subject_requests where id = :'export_request'), 'completed', 'export answers the request');
select throws_ok(format($$select public.create_data_subject_export_link(%L, %L, now() + interval '8 days')$$, :'export_request', repeat('t', 43)),
  '22023', 'invalid_link_expiry', 'a link lives at most seven days');
select public.create_data_subject_export_link(:'export_request', repeat('t', 43), now() + interval '1 day') as link_id \gset
select is((select count(*) from public.data_subject_export_links where id = :'link_id'), 1::bigint, 'officer sees the link without its hash');
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000003401"}';
select is((select count(*) from public.data_subject_requests), 0::bigint, 'another tenant sees no requests');
select is((select count(*) from public.data_subject_export_links), 0::bigint, 'another tenant sees no export links');
reset role;

set local role service_role;
select is(public.consume_data_subject_export_link(repeat('t', 43)) #>> '{conversations,0,messages,0,body}', 'Fiyat nedir?', 'the signed link returns the export');
select is(public.consume_data_subject_export_link(repeat('x', 43)), null::jsonb, 'an unknown token returns nothing');
select public.consume_data_subject_export_link(repeat('t', 43)) is not null as second_download \gset
select public.consume_data_subject_export_link(repeat('t', 43)) is not null as third_download \gset
select is(public.consume_data_subject_export_link(repeat('t', 43)), null::jsonb, 'a link stops after its download limit');
reset role;
update public.data_subject_export_links set download_count = 0 where id = :'link_id';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000003401"}';
select lives_ok(format($$select public.revoke_data_subject_export_link(%L)$$, :'link_id'), 'officer revokes the link');
reset role;
set local role service_role;
select is(public.consume_data_subject_export_link(repeat('t', 43)), null::jsonb, 'a revoked link returns nothing');
reset role;
select is((select count(*) from public.audit_events where action = 'privacy.export_downloaded' and entity_id = :'export_request'), 3::bigint,
  'each download is audited');

-- Consent ledger -----------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"a3333333-3333-4333-8333-333333333333","session_id":"a3333333-0000-4000-8000-000000003401"}';
select ok((select count(*) from public.consent_ledger('a0000000-0000-4000-8000-000000000001')) >= 0,
  'admin reads the consent ledger');
reset role;
insert into public.visitor_consents (organization_id, site_id, visitor_id, purpose, granted, text_version, source)
values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000003522', 'conversation_memory', false, 'memory-2026-11-26', 'widget');
set local role authenticated;
set local request.jwt.claims = '{"sub":"a3333333-3333-4333-8333-333333333333","session_id":"a3333333-0000-4000-8000-000000003401"}';
select is((select row(purpose, granted, text_version, source)::text from public.consent_ledger('a0000000-0000-4000-8000-000000000001')
  where subject_id = 'a0000000-0000-4000-8000-000000003522'),
  '(conversation_memory,f,memory-2026-11-26,widget)', 'ledger shows purpose, answer, text version and source');

-- Retention ------------------------------------------------------------------------

reset role;
insert into public.visitor_identities (id, organization_id, site_id, secret_hash, last_seen_at, created_at) values
  ('a0000000-0000-4000-8000-000000003524', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', repeat('4', 43), now() - interval '90 days', now() - interval '90 days'),
  ('b0000000-0000-4000-8000-000000003524', 'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101', repeat('5', 43), now() - interval '90 days', now() - interval '90 days');
insert into public.conversations (id, organization_id, site_id, visitor_id, last_message_at, created_at) values
  ('a0000000-0000-4000-8000-000000003534', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000003524', now() - interval '90 days', now() - interval '90 days'),
  ('b0000000-0000-4000-8000-000000003534', 'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101', 'b0000000-0000-4000-8000-000000003524', now() - interval '90 days', now() - interval '90 days');
insert into public.analytics_events (id, organization_id, site_id, event_type, session_id, surface, payload_hash, occurred_at, recorded_at)
values (gen_random_uuid(), 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'view', gen_random_uuid(), 'page', repeat('9', 64), now() - interval '60 days', now() - interval '60 days');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000003401"}';
select throws_ok($$select public.set_retention_policy('a0000000-0000-4000-8000-000000000001', 10, 30, 32, 1, 365, 365)$$,
  '23514', null, 'retention cannot go below the minimum window');
select lives_ok($$select public.set_retention_policy('a0000000-0000-4000-8000-000000000001', 30, 30, 32, 1, 365, 365)$$,
  'owner shortens retention for tenant A');
select throws_ok($$select * from public.run_retention('daily:2026-12-05')$$, '42501', null, 'a signed-in user cannot run the retention job');
reset role;

set local role service_role;
select throws_ok($$select * from public.run_retention('Bad Key')$$, '22023', 'invalid_run_key', 'run key is validated');
select throws_ok($$select * from public.run_retention('daily:future', now() + interval '1 day')$$, '22023', 'future_cutoff', 'a future cutoff is refused');
create temporary table first_run as select * from public.run_retention('daily:2026-12-05');
create temporary table second_run as select * from public.run_retention('daily:2026-12-05');
create temporary table third_run as select * from public.run_retention('daily:2026-12-06');
reset role;

select is((select (counts ->> 'conversations')::int from first_run where organization_id = 'a0000000-0000-4000-8000-000000000001'), 1,
  'retention erases the expired conversation of tenant A');
select is((select (counts ->> 'visitor_identities')::int from first_run where organization_id = 'a0000000-0000-4000-8000-000000000001'), 1,
  'retention erases the inactive visitor without newer conversations');
select ok((select (counts ->> 'analytics_events')::int >= 1 from first_run where organization_id = 'a0000000-0000-4000-8000-000000000001'),
  'retention deletes analytics past the window');
select is((select count(*) from public.conversations where id = 'a0000000-0000-4000-8000-000000003534'), 0::bigint, 'expired conversation is gone');
select is((select count(*) from public.conversations where id = 'a0000000-0000-4000-8000-000000003532'), 1::bigint, 'recent conversation is kept');
select is((select count(*) from public.conversations where id = 'b0000000-0000-4000-8000-000000003534'), 1::bigint,
  'tenant B keeps its 90 day old conversation under its default policy');
select is((select (counts ->> 'replayed')::boolean from second_run where organization_id = 'a0000000-0000-4000-8000-000000000001'), true,
  'the same run key replays the stored result');
select is((select counts - 'replayed' from second_run where organization_id = 'a0000000-0000-4000-8000-000000000001'),
  (select counts from first_run where organization_id = 'a0000000-0000-4000-8000-000000000001'), 'a replay reports the first result');
select is((select sum(value::text::int) from third_run, jsonb_each(counts) where organization_id = 'a0000000-0000-4000-8000-000000000001'), 0::bigint,
  'a new run over the same data deletes nothing');
select is((select count(*) from public.retention_runs where organization_id = 'a0000000-0000-4000-8000-000000000001'), 2::bigint,
  'each run key is recorded once');

-- Support access ---------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000003401"}';
select throws_ok($$select public.grant_support_access('a0000000-0000-4000-8000-000000000001', 'b1111111-1111-4111-8111-111111111111', 'incident', 2)$$,
  '22023', 'not_support_staff', 'only registered support staff can be granted');
reset role;
insert into private.platform_support_staff (user_id) values ('b1111111-1111-4111-8111-111111111111');
set local role authenticated;
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000003401"}';
select throws_ok($$select public.grant_support_access('a0000000-0000-4000-8000-000000000001', 'b1111111-1111-4111-8111-111111111111', 'incident', 2)$$,
  '42501', 'privacy_officer_required', 'viewer cannot grant support access');
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000003401"}';
select throws_ok($$select public.grant_support_access('a0000000-0000-4000-8000-000000000001', 'b1111111-1111-4111-8111-111111111111', 'incident', 73)$$,
  '22023', 'invalid_support_window', 'support access lasts at most 72 hours');
select public.grant_support_access('a0000000-0000-4000-8000-000000000001', 'b1111111-1111-4111-8111-111111111111', 'incident', 2) as grant_id \gset
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000003401"}';
select is(public.support_read_conversation('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000003532') #>> '{messages,0,body}',
  'Fiyat nedir?', 'granted support reads one conversation');
select is((select count(*) from public.conversations where organization_id = 'a0000000-0000-4000-8000-000000000001'), 0::bigint,
  'a grant does not open table-level access');
select is((select count(*) from public.support_access_grants where id = :'grant_id'), 1::bigint, 'support sees its own grant');
reset role;
select is((select count(*) from public.audit_events where action = 'support.conversation_read'
  and actor_user_id = 'b1111111-1111-4111-8111-111111111111' and entity_id = 'a0000000-0000-4000-8000-000000003532'), 1::bigint,
  'every support read is audited with the support user');
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000003401"}';
select lives_ok(format($$select public.revoke_support_access(%L)$$, :'grant_id'), 'owner revokes support access');
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000003401"}';
select throws_ok($$select public.support_read_conversation('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000003532')$$,
  '42501', 'support_access_required', 'a revoked grant reads nothing');

select * from finish();
rollback;
