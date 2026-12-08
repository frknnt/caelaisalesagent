begin;
\ir _support/seed_baseline.psql
select plan(35);

-- P3.5 onboarding wizard: ordered steps, no skipped critical step, immutable
-- preview evidence, tenant isolation and role checks. Transaction-local.

insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after, refreshed_at)
values
  ('a1111111-0000-4000-8000-000000003501', 'a1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a2222222-0000-4000-8000-000000003501', 'a2222222-2222-4222-8222-222222222222', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a4444444-0000-4000-8000-000000003501', 'a4444444-4444-4444-8444-444444444444', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('b1111111-0000-4000-8000-000000003501', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update set not_after = excluded.not_after, user_id = excluded.user_id;

-- Privileges ------------------------------------------------------------------
select ok((select bool_and(relrowsecurity) from pg_class where oid in (
  'public.onboarding_runs'::regclass, 'public.onboarding_preview_evidence'::regclass
)), 'RLS is enabled on both P3.5 tables');
select ok(not has_table_privilege('anon', 'public.onboarding_runs', 'select')
  and not has_table_privilege('anon', 'public.onboarding_preview_evidence', 'select'), 'anon reads nothing');
select ok(has_table_privilege('authenticated', 'public.onboarding_runs', 'select')
  and not has_table_privilege('authenticated', 'public.onboarding_runs', 'insert,update,delete')
  and not has_table_privilege('authenticated', 'public.onboarding_preview_evidence', 'insert,update,delete'), 'browser reads but never writes runs or evidence');
select ok(not has_table_privilege('service_role', 'public.onboarding_preview_evidence', 'insert,update,delete'), 'even the service role writes evidence only through the RPC');
select ok(not has_function_privilege('authenticated', 'public.record_onboarding_preview(uuid, uuid, uuid, text, text, boolean)', 'execute')
  and has_function_privilege('service_role', 'public.record_onboarding_preview(uuid, uuid, uuid, text, text, boolean)', 'execute'), 'a browser cannot forge preview evidence');
select ok(not has_function_privilege('anon', 'public.publish_onboarding(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.start_onboarding(uuid, text, text, text, text)', 'execute'), 'anon cannot start or publish');

-- Start: owner allow, editor/viewer/other tenant deny --------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000003501"}';
select throws_ok($$select public.start_onboarding('a0000000-0000-4000-8000-000000000001', 'Editor site', 'Editor', 'education')$$,
  '42501', 'permission_denied', 'editor cannot create a site');
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000003501"}';
select throws_ok($$select public.start_onboarding('a0000000-0000-4000-8000-000000000001', 'Foreign site', 'Foreign', 'education')$$,
  '42501', 'permission_denied', 'another tenant owner cannot start onboarding in tenant A');

set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000003501"}';
select throws_ok($$select public.start_onboarding('a0000000-0000-4000-8000-000000000001', 'P35 Site', 'P35', 'retail')$$,
  '22023', 'onboarding_invalid', 'unknown template pack is rejected');
select lives_ok($$select public.start_onboarding('a0000000-0000-4000-8000-000000000001', 'P35 Site', 'P35 Public', 'b2b_saas')$$,
  'owner starts onboarding from a template pack');
select lives_ok($$select public.start_onboarding('a0000000-0000-4000-8000-000000000001', 'P35 Clone', 'P35 Clone', 'b2b_saas')$$,
  'the same pack clones into a second, independent site');
select is((select count(*) from public.onboarding_runs where template_key = 'b2b_saas'), 2::bigint, 'each clone has its own run');
select is((select count(distinct site_id) from public.onboarding_runs where template_key = 'b2b_saas'), 2::bigint, 'clones never share a site');
select is(public.onboarding_status((select id from public.sites where name = 'P35 Site')),
  '{"site":false,"knowledge":false,"agent":false,"schema":false,"result":false,"route":false,"test":false,"publish":false}'::jsonb,
  'a new run starts with every step open');
select throws_ok($$select public.publish_onboarding((select id from public.sites where name = 'P35 Site'))$$,
  '55000', 'onboarding_step_missing', 'publishing an empty run is refused');

-- Tenant isolation ---------------------------------------------------------------
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000003501"}';
select is((select count(*) from public.onboarding_runs), 0::bigint, 'tenant B sees no tenant A run');
select throws_ok($$select public.onboarding_status('a0000000-0000-4000-8000-000000000101')$$,
  '42501', 'permission_denied', 'tenant B cannot read tenant A status');

-- Step: site -------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000003501"}';
do $$ begin
  perform public.add_preview_domain((select id from public.sites where name = 'P35 Site'), 'p35.example.test', now() + interval '30 days');
  perform public.create_site_key((select id from public.sites where name = 'P35 Site'), 'preview', now() + interval '30 days');
end $$;
select ok((public.onboarding_status((select id from public.sites where name = 'P35 Site'))->>'site')::boolean, 'domain plus active key completes the site step');

-- Step: knowledge (approved fixture; ingestion is covered by its own suite) ------
reset role;
insert into public.knowledge_sources (
  id, organization_id, site_id, source_type, name, source_key, status, progress,
  created_by, publication_status, approved_at, approved_by, freshness_checked_at, fresh_until
) values (
  'c3500000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001',
  (select id from public.sites where name = 'P35 Site'), 'manual', 'P3.5 demo FAQ', repeat('5', 64),
  'ready', 100, 'a1111111-1111-4111-8111-111111111111', 'approved', now(),
  'a1111111-1111-4111-8111-111111111111', now(), now() + interval '1 day'
);
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000003501"}';
select ok((public.onboarding_status((select id from public.sites where name = 'P35 Site'))->>'knowledge')::boolean, 'an approved source completes the knowledge step');

-- Step: agent ------------------------------------------------------------------
select lives_ok($$select public.save_agent_draft(
  (select id from public.sites where name = 'P35 Site'), null, 'Cael Urun Asistani', 'concise',
  'Merhaba, ben yapay zeka asistaniyim.', array['hukuki tavsiye'], 'risk_or_request',
  'demo', 'grounded-demo-v1', 0, 0, 30, array['c3500000-0000-4000-8000-000000000001']::uuid[]
)$$, 'agent draft grounded on the approved source');
select ok((public.onboarding_status((select id from public.sites where name = 'P35 Site'))->>'agent')::boolean, 'grounded draft completes the agent step');

-- Steps: schema and result --------------------------------------------------------
do $$
declare site uuid := (select id from public.sites where name = 'P35 Site'); v uuid;
begin
  v := public.save_conversion_schema_draft(site, null, null, 'Lead form',
    '{"contractVersion":1,"title":"Lead form","steps":[{"id":"step_one","title":"Contact","fieldIds":["email"]}],"fields":[{"id":"email","type":"email","label":"Email","required":true}],"successAction":{"type":"message","message":"Thanks"}}'::jsonb);
  perform public.publish_conversion_schema_version((select schema_id from public.conversion_schema_versions where id = v), v);
  v := public.save_result_template_draft(site, null, null, 'software-evaluation', 'Software evaluation', 'agency_consulting',
    '{"contractVersion":1,"vertical":"agency_consulting","title":"Software evaluation","description":"Safe snapshot","inputs":[{"key":"primary_goal","label":"Primary goal","required":true,"maxLength":120},{"key":"constraint","label":"Constraint","required":false,"maxLength":120}],"sections":[{"id":"snapshot","title":"Snapshot"},{"id":"next","title":"Next"}],"disclaimer":"Informational only; no outcome is promised."}'::jsonb);
  perform public.publish_result_template_version((select template_id from public.result_template_versions where id = v), v);
end $$;
select ok((public.onboarding_status((select id from public.sites where name = 'P35 Site'))->>'schema')::boolean
  and (public.onboarding_status((select id from public.sites where name = 'P35 Site'))->>'result')::boolean, 'published form and result complete their steps');

-- Step: route --------------------------------------------------------------------
select throws_ok($$select public.configure_onboarding_route((select id from public.sites where name = 'P35 Site'), 'http://insecure.example.test')$$,
  '22023', 'onboarding_route_invalid', 'handoff destination must be https');
select throws_ok($$select public.publish_onboarding((select id from public.sites where name = 'P35 Site'))$$,
  '55000', 'onboarding_step_missing', 'route cannot be skipped');
select lives_ok($$select public.configure_onboarding_route((select id from public.sites where name = 'P35 Site'), 'https://p35.example.test/iletisim')$$,
  'owner sets the human handoff destination');
select ok((public.onboarding_status((select id from public.sites where name = 'P35 Site'))->>'route')::boolean, 'handoff url plus default rubric completes routing');

-- Step: test ---------------------------------------------------------------------
select throws_ok($$select public.publish_onboarding((select id from public.sites where name = 'P35 Site'))$$,
  '55000', 'onboarding_step_missing', 'publish without stored preview evidence is refused');
set local role service_role;
select throws_ok($$select public.record_onboarding_preview((select id from public.sites where name = 'P35 Site'),
  'a2222222-2222-4222-8222-222222222222', (select draft_version_id from public.agents where site_id = (select id from public.sites where name = 'P35 Site')),
  'Merhaba', 'Ben yapay zeka asistaniyim.', false)$$, '42501', 'permission_denied', 'a viewer cannot be recorded as the tester');
select lives_ok($$select public.record_onboarding_preview((select id from public.sites where name = 'P35 Site'),
  'a1111111-1111-4111-8111-111111111111', (select draft_version_id from public.agents where site_id = (select id from public.sites where name = 'P35 Site')),
  'Merhaba', 'Size yardimci olacagim.', false)$$, 'a reply without AI disclosure is stored');
select is((select passed from public.onboarding_preview_evidence order by created_at desc limit 1), false, 'a reply without AI disclosure does not pass');
select lives_ok($$select public.record_onboarding_preview((select id from public.sites where name = 'P35 Site'),
  'a1111111-1111-4111-8111-111111111111', (select draft_version_id from public.agents where site_id = (select id from public.sites where name = 'P35 Site')),
  'Merhaba', 'Ben Cael Urun Asistani, bir yapay zeka asistaniyim.', false)$$, 'a disclosed reply is stored as passing evidence');
reset role;
select throws_ok($$delete from public.onboarding_preview_evidence$$, '55000', 'onboarding_evidence_immutable', 'evidence is append-only, even for the table owner');

-- Publish --------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000003501"}';
select throws_ok($$select public.publish_onboarding((select id from public.sites where name = 'P35 Site'))$$,
  '42501', 'permission_denied', 'a viewer cannot publish');
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000003501"}';
select lives_ok($$select public.publish_onboarding((select id from public.sites where name = 'P35 Site'))$$,
  'every step done: owner publishes');
select ok((select a.published_version_id is not null and a.draft_version_id is null and r.status = 'published'
  and r.published_agent_version_id = a.published_version_id
  from public.agents a join public.onboarding_runs r on r.site_id = a.site_id
  where a.site_id = (select id from public.sites where name = 'P35 Site')), 'agent is live and the run records the published version');

select * from finish();
rollback;
