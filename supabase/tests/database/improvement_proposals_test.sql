-- P5.3 human-approved improvement: AI drafts only, invalid schemas and risky
-- consent/sensitive fields are caught by the database, publishing needs a
-- signed-in human with risk acknowledgement, suggestions carry evidence, and
-- every change is a schema version with a rollback path. Tenant isolation.
begin;
\ir _support/seed_baseline.psql
select plan(52);

\set base_def '{"contractVersion":1,"title":"Lead","steps":[{"id":"contact_step","title":"Contact","fieldIds":["work_email","budget"]}],"fields":[{"id":"work_email","type":"email","label":"Work email","required":true},{"id":"budget","type":"text","label":"Budget","required":true}],"successAction":{"type":"message","message":"Thanks"}}'
\set opt_def '{"contractVersion":1,"title":"Lead","steps":[{"id":"contact_step","title":"Contact","fieldIds":["work_email","budget"]}],"fields":[{"id":"work_email","type":"email","label":"Work email","required":true},{"id":"budget","type":"text","label":"Budget","required":false}],"successAction":{"type":"message","message":"Thanks"}}'
\set consent_def '{"contractVersion":1,"title":"Lead","steps":[{"id":"contact_step","title":"Contact","fieldIds":["work_email","marketing_consent"]}],"fields":[{"id":"work_email","type":"email","label":"Work email","required":true},{"id":"marketing_consent","type":"consent","label":"Marketing","required":false,"consent":{"purpose":"marketing","text":"I agree to product updates.","textVersion":"marketing-v1"}}],"successAction":{"type":"message","message":"Thanks"}}'
\set sens_def '{"contractVersion":1,"title":"Lead","steps":[{"id":"contact_step","title":"Contact","fieldIds":["work_email","budget","national_id"]}],"fields":[{"id":"work_email","type":"email","label":"Work email","required":true},{"id":"budget","type":"text","label":"Budget","required":true},{"id":"national_id","type":"text","label":"TC kimlik no","required":false}],"successAction":{"type":"message","message":"Thanks"}}'
\set bad_def '{"contractVersion":1,"title":"Broken","steps":[],"fields":[{"id":"x","type":"script","label":"","required":"yes"}],"successAction":{"type":"message","message":"Thanks"}}'
\set quality_ok '{"score":82,"passed":true,"checks":[]}'
\set quality_bad '{"score":40,"passed":false,"checks":[{"id":"contact","status":"fail"}]}'
\set generator '{"provider":"fake","model":"fake-model-1","simulated":true}'
\set evidence '[{"metric":"question_drop_off","fieldKey":"budget","value":0.62,"numerator":62,"denominator":100,"sampleSize":100,"window":"2026-11-06..2026-12-06"}]'

-- Structure, RLS and grants ----------------------------------------------------
select ok((select bool_and(relrowsecurity) from pg_class where oid in (
  'public.improvement_proposals'::regclass, 'public.improvement_proposal_events'::regclass)),
  'improvement tables have RLS');
select ok(not has_table_privilege('anon', 'public.improvement_proposals', 'select,insert,update,delete'),
  'anon has no proposal privileges');
select ok(has_table_privilege('authenticated', 'public.improvement_proposals', 'select')
  and not has_table_privilege('authenticated', 'public.improvement_proposals', 'insert,update,delete')
  and not has_table_privilege('authenticated', 'public.improvement_proposal_events', 'insert,update,delete'),
  'members are read-only on proposal tables');
select ok(not has_table_privilege('service_role', 'public.improvement_proposals', 'insert,update,delete')
  and not has_table_privilege('service_role', 'public.improvement_proposal_events', 'insert,update,delete'),
  'service_role cannot write proposals directly');
select ok(has_function_privilege('authenticated', 'public.publish_improvement_proposal(uuid,text[],text)', 'execute')
  and not has_function_privilege('service_role', 'public.publish_improvement_proposal(uuid,text[],text)', 'execute')
  and not has_function_privilege('anon', 'public.publish_improvement_proposal(uuid,text[],text)', 'execute'),
  'publishing needs a signed-in human; no automatic publisher has the grant');
select ok(not has_function_privilege('service_role', 'public.create_improvement_proposal(uuid,text,text,text,uuid,text,jsonb,jsonb,jsonb,jsonb,jsonb,jsonb,jsonb,jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.create_improvement_proposal(uuid,text,text,text,uuid,text,jsonb,jsonb,jsonb,jsonb,jsonb,jsonb,jsonb,jsonb)', 'execute'),
  'drafts are created only in a member session');
select ok(not has_function_privilege('authenticated', 'private.improvement_risk_codes(jsonb,jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'private.merge_improvement_risks(jsonb,text[])', 'execute'),
  'private risk helpers are not callable');

-- Authoritative risk rules ------------------------------------------------------
select is(private.improvement_risk_codes(:'base_def'::jsonb, :'consent_def'::jsonb), array['consent_changed'],
  'adding a consent field is a consent change');
select is(private.improvement_risk_codes(:'base_def'::jsonb, :'sens_def'::jsonb), array['sensitive_field'],
  'a national id question is a sensitive field');
select is(private.improvement_risk_codes(:'base_def'::jsonb, :'opt_def'::jsonb), '{}'::text[],
  'making a field optional carries no database risk');
select is(private.improvement_risk_codes(:'consent_def'::jsonb, :'base_def'::jsonb), array['consent_changed'],
  'removing consent is a consent change too');

-- Fixtures: member sessions and a published base schema ---------------------------
insert into auth.sessions(id, user_id, created_at, updated_at, aal, not_after, refreshed_at) values
  ('e5300000-0000-4000-8000-000000000901', 'a1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('e5300000-0000-4000-8000-000000000902', 'a4444444-4444-4444-8444-444444444444', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('e5300000-0000-4000-8000-000000000903', 'a2222222-2222-4222-8222-222222222222', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('e5300000-0000-4000-8000-000000000904', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update set not_after = excluded.not_after;

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"e5300000-0000-4000-8000-000000000901"}';
select public.save_conversion_schema_draft('a0000000-0000-4000-8000-000000000101', null, null, 'P53 base form', :'base_def'::jsonb) as base_version \gset
select schema_id as base_schema from public.conversion_schema_versions where id = :'base_version' \gset
select public.publish_conversion_schema_version(:'base_schema', :'base_version');

-- Editor drafts -----------------------------------------------------------------
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"e5300000-0000-4000-8000-000000000902"}';
select public.create_improvement_proposal('a0000000-0000-4000-8000-000000000101', 'prompt_to_form',
  'Consent form', 'Build a short lead form with marketing permission', null, 'P53 prompt form',
  :'consent_def'::jsonb, null, null, '[]'::jsonb, '[]'::jsonb, :'quality_ok'::jsonb, '[]'::jsonb, :'generator'::jsonb) as p_new \gset
select ok((select status = 'draft' and schema_id is null from public.improvement_proposals where id = :'p_new'),
  'a prompt draft is stored as a draft only');
select ok((select risk_flags @> '[{"code":"consent_changed","severity":"high","authoritative":true}]'
  from public.improvement_proposals where id = :'p_new'),
  'the database flags consent even when the caller sends no risks');
select is((select count(*)::int from public.conversion_schemas where name = 'P53 prompt form'), 0,
  'drafting does not create or publish a form');
select throws_ok(format($t$select public.create_improvement_proposal('a0000000-0000-4000-8000-000000000101', 'prompt_to_form',
  'Broken', 'Generated an invalid schema for this prompt', null, 'P53 broken', %L::jsonb, null, null,
  '[]'::jsonb, '[]'::jsonb, %L::jsonb, '[]'::jsonb, %L::jsonb)$t$, :'bad_def', :'quality_ok', :'generator'),
  '22023', 'invalid_conversion_schema', 'an invalid generated schema is rejected');
select throws_ok(format($t$select public.create_improvement_proposal('a0000000-0000-4000-8000-000000000101', 'prompt_to_form',
  'Bad rubric', 'Generated a rubric with an unknown criterion', null, 'P53 rubric', %L::jsonb,
  '{"criteria":[{"key":"mood","weight":50,"fields":[],"required":false}],"thresholds":{"qualified":70,"promising":40}}'::jsonb,
  null, '[]'::jsonb, '[]'::jsonb, %L::jsonb, '[]'::jsonb, %L::jsonb)$t$, :'opt_def', :'quality_ok', :'generator'),
  '22023', 'improvement_rubric_invalid', 'an invalid generated rubric is rejected');
select throws_ok(format($t$select public.create_improvement_proposal('a0000000-0000-4000-8000-000000000101', 'analytics_suggestion',
  'No proof', null, %L::uuid, 'P53 base form', %L::jsonb, null, null, '[]'::jsonb, '[]'::jsonb, %L::jsonb, '[]'::jsonb, %L::jsonb)$t$,
  :'base_schema', :'opt_def', :'quality_ok', :'generator'),
  '22023', 'improvement_evidence_required', 'an analytics suggestion without evidence is rejected');
select throws_ok(format($t$select public.create_improvement_proposal('a0000000-0000-4000-8000-000000000101', 'analytics_suggestion',
  'Weak proof', null, %L::uuid, 'P53 base form', %L::jsonb, null, null, '[]'::jsonb, '[]'::jsonb, %L::jsonb,
  '[{"metric":"question_drop_off","sampleSize":0,"window":"2026-11"}]'::jsonb, %L::jsonb)$t$,
  :'base_schema', :'opt_def', :'quality_ok', :'generator'),
  '22023', 'improvement_evidence_required', 'evidence needs a real sample size');
select public.create_improvement_proposal('a0000000-0000-4000-8000-000000000101', 'analytics_suggestion',
  'Make budget optional', null, :'base_schema', 'ignored', :'opt_def'::jsonb, null, null,
  '[{"kind":"changed","path":"fields.budget.required","before":true,"after":false}]'::jsonb, '[]'::jsonb,
  :'quality_ok'::jsonb, :'evidence'::jsonb, :'generator'::jsonb) as p_opt \gset
select ok((select base_version_id = :'base_version'::uuid and schema_name = 'P53 base form' and jsonb_array_length(evidence) = 1
  from public.improvement_proposals where id = :'p_opt'), 'a suggestion pins the published base version and keeps its evidence');
select public.create_improvement_proposal('a0000000-0000-4000-8000-000000000101', 'analytics_suggestion',
  'Ask for identity', null, :'base_schema', 'ignored', :'sens_def'::jsonb, null, null, '[]'::jsonb,
  '[{"code":"sensitive_field","severity":"low","message":"Looks harmless"}]'::jsonb,
  :'quality_ok'::jsonb, :'evidence'::jsonb, :'generator'::jsonb) as p_sens \gset
select ok((select risk_flags @> '[{"code":"sensitive_field","severity":"high"}]' and not risk_flags @> '[{"code":"sensitive_field","severity":"low"}]'
  from public.improvement_proposals where id = :'p_sens'), 'a caller cannot downgrade a database risk');
select public.create_improvement_proposal('a0000000-0000-4000-8000-000000000101', 'prompt_to_form',
  'Low quality', 'A form that fails the template quality evaluation', null, 'P53 low quality',
  :'base_def'::jsonb, null, null, '[]'::jsonb, '[]'::jsonb, :'quality_bad'::jsonb, '[]'::jsonb, :'generator'::jsonb) as p_lowq \gset
select ok((select count(*) = 4 from public.improvement_proposal_events
  where action = 'drafted' and proposal_id in (:'p_new', :'p_opt', :'p_sens', :'p_lowq')), 'every draft is audited');

-- Human approval gates ------------------------------------------------------------
select throws_ok(format($t$select public.publish_improvement_proposal(%L, array['consent_changed'], 'Reviewed consent copy')$t$, :'p_new'),
  '42501', 'improvement_high_risk_requires_admin', 'an editor cannot publish a high-risk change');
select throws_ok(format($t$select public.publish_improvement_proposal(%L, '{}', '')$t$, :'p_opt'),
  '22023', 'improvement_note_required', 'publishing needs a review note');
select lives_ok(format($t$select public.publish_improvement_proposal(%L, '{}', 'Reviewed drop-off evidence')$t$, :'p_opt'),
  'an editor publishes a low-risk reviewed change');
select ok((select s.published_version_id = p.published_version_id and p.previous_published_version_id = :'base_version'::uuid
  and p.status = 'published' and p.decided_by = 'a4444444-4444-4444-8444-444444444444'
  from public.improvement_proposals p join public.conversion_schemas s on s.id = p.schema_id where p.id = :'p_opt'),
  'publishing creates and publishes a new schema version and records the human');
select is((select v.definition from public.conversion_schema_versions v
  join public.improvement_proposals p on p.published_version_id = v.id where p.id = :'p_opt'), :'opt_def'::jsonb,
  'the published version is exactly the reviewed draft');
select ok((select count(*) = 1 from public.improvement_proposal_events where proposal_id = :'p_opt' and action = 'published'
  and details ? 'from_version_id' and details ? 'to_version_id'), 'publish audit stores the version diff endpoints');
select ok((select count(*) >= 1 from public.conversion_schema_events where schema_id = :'base_schema' and action = 'published'
  and actor_user_id = 'a4444444-4444-4444-8444-444444444444'), 'the schema version history shows the change');
select throws_ok($t$insert into public.improvement_proposals(organization_id, site_id, origin, title, schema_name, proposed_definition,
  diff, risk_flags, quality, generator, content_hash, created_by)
  values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'prompt_to_form', 'Direct', 'Direct',
  '{}'::jsonb, '[]'::jsonb, '[]'::jsonb, '{}'::jsonb, '{}'::jsonb, repeat('a', 64), 'a4444444-4444-4444-8444-444444444444')$t$,
  '42501', null, 'members cannot write proposals directly');

-- Owner decisions -----------------------------------------------------------------
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"e5300000-0000-4000-8000-000000000901"}';
select throws_ok(format($t$select public.publish_improvement_proposal(%L, '{}', 'Looks good to me')$t$, :'p_new'),
  '22023', 'improvement_risk_unacknowledged', 'every risk flag must be acknowledged');
select throws_ok(format($t$select public.publish_improvement_proposal(%L, '{}', 'Ship the low quality one')$t$, :'p_lowq'),
  '55000', 'improvement_quality_failed', 'a draft that fails the quality evaluation cannot be published');
select throws_ok(format($t$select public.publish_improvement_proposal(%L, array['sensitive_field'], 'Approve identity question')$t$, :'p_sens'),
  '40001', 'improvement_proposal_stale', 'a draft based on an older version cannot overwrite a newer one');
select lives_ok(format($t$select public.publish_improvement_proposal(%L, array['consent_changed'], 'Legal reviewed consent text')$t$, :'p_new'),
  'an owner publishes an acknowledged high-risk change');
select ok((select s.published_version_id = p.published_version_id and s.name = 'P53 prompt form'
  from public.improvement_proposals p join public.conversion_schemas s on s.id = p.schema_id where p.id = :'p_new'),
  'a prompt-to-form draft becomes a new, versioned form only after approval');
select ok((select acknowledged_risks = array['consent_changed'] from public.improvement_proposals where id = :'p_new'),
  'acknowledged risks are recorded');
select throws_ok(format($t$select public.rollback_improvement_proposal(%L, 'Undo new form')$t$, :'p_new'),
  '55000', 'improvement_rollback_unavailable', 'a brand-new form has no earlier version to roll back to');

-- Rollback ------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"e5300000-0000-4000-8000-000000000902"}';
select lives_ok(format($t$select public.rollback_improvement_proposal(%L, 'Qualified rate dropped')$t$, :'p_opt'),
  'an editor rolls back a published improvement');
select is((select published_version_id from public.conversion_schemas where id = :'base_schema'), :'base_version'::uuid,
  'rollback restores the previous published version');
select ok((select status = 'rolled_back' and rolled_back_by is not null from public.improvement_proposals where id = :'p_opt')
  and (select count(*) = 1 from public.improvement_proposal_events where proposal_id = :'p_opt' and action = 'rolled_back'),
  'rollback is stored and audited');
select throws_ok(format($t$select public.rollback_improvement_proposal(%L, 'Twice')$t$, :'p_opt'),
  '55000', 'improvement_transition_invalid', 'a proposal rolls back once');
select lives_ok(format($t$select public.reject_improvement_proposal(%L, 'Identity data is out of scope')$t$, :'p_sens'),
  'an editor rejects a draft');
select throws_ok(format($t$select public.publish_improvement_proposal(%L, array['sensitive_field'], 'Changed my mind')$t$, :'p_sens'),
  '55000', 'improvement_transition_invalid', 'a rejected draft cannot be published');

-- Viewer and tenant isolation -------------------------------------------------------
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"e5300000-0000-4000-8000-000000000903"}';
select ok((select count(*) >= 4 from public.improvement_proposals where organization_id = 'a0000000-0000-4000-8000-000000000001'),
  'a viewer can read proposals');
select throws_ok(format($t$select public.reject_improvement_proposal(%L, 'no')$t$, :'p_lowq'),
  '42501', 'improvement_permission_denied', 'a viewer cannot decide');
select throws_ok(format($t$select public.create_improvement_proposal('a0000000-0000-4000-8000-000000000101', 'prompt_to_form',
  'Viewer form', 'Viewer tries to draft a form here', null, 'P53 viewer', %L::jsonb, null, null, '[]'::jsonb, '[]'::jsonb,
  %L::jsonb, '[]'::jsonb, %L::jsonb)$t$, :'opt_def', :'quality_ok', :'generator'),
  '42501', 'improvement_permission_denied', 'a viewer cannot draft');
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"e5300000-0000-4000-8000-000000000904"}';
select is((select count(*)::int from public.improvement_proposals where organization_id = 'a0000000-0000-4000-8000-000000000001'), 0,
  'another tenant sees no proposals');
select throws_ok(format($t$select public.publish_improvement_proposal(%L, '{}', 'Cross tenant publish')$t$, :'p_lowq'),
  '42501', 'improvement_permission_denied', 'another tenant cannot publish');
select throws_ok(format($t$select public.create_improvement_proposal('a0000000-0000-4000-8000-000000000101', 'prompt_to_form',
  'Cross', 'Cross tenant draft into tenant A', null, 'P53 cross', %L::jsonb, null, null, '[]'::jsonb, '[]'::jsonb,
  %L::jsonb, '[]'::jsonb, %L::jsonb)$t$, :'opt_def', :'quality_ok', :'generator'),
  '42501', 'improvement_permission_denied', 'another tenant cannot draft on this site');

-- Immutability (as the table owner, so grants cannot hide the guard) ----------------
reset role;
select throws_ok(format($t$update public.improvement_proposals set proposed_definition = %L::jsonb where id = %L$t$, :'opt_def', :'p_lowq'),
  '55000', 'improvement_proposal_immutable', 'draft content cannot be edited in place');
select throws_ok(format($t$update public.improvement_proposals set status = 'draft' where id = %L$t$, :'p_opt'),
  '55000', 'improvement_transition_invalid', 'status only moves forward');
select throws_ok($t$update public.improvement_proposal_events set note = 'rewritten'$t$,
  '55000', 'improvement_events_append_only', 'the audit trail is append-only');

-- No automatic publisher ----------------------------------------------------------
set local role service_role;
select throws_ok(format($t$select public.publish_improvement_proposal(%L, '{}', 'Automatic publish')$t$, :'p_lowq'),
  '42501', null, 'service_role (any automation or AI job) cannot publish');

select * from finish();
rollback;
