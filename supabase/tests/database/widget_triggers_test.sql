begin;
\ir _support/seed_baseline.psql
select plan(25);

insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after, refreshed_at)
values
  ('a4444444-0000-4000-8000-000000000824', 'a4444444-4444-4444-8444-444444444444', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a2222222-0000-4000-8000-000000000824', 'a2222222-2222-4222-8222-222222222222', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('b1111111-0000-4000-8000-000000000824', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update set not_after = excluded.not_after, user_id = excluded.user_id;

insert into public.conversion_schemas (id, organization_id, site_id, name, created_by) values
  ('a0000000-0000-4000-8000-000000000831', 'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000101', 'Trigger form A', 'a4444444-4444-4444-8444-444444444444'),
  ('b0000000-0000-4000-8000-000000000831', 'b0000000-0000-4000-8000-000000000001',
   'b0000000-0000-4000-8000-000000000101', 'Trigger form B', 'b1111111-1111-4111-8111-111111111111');
insert into public.site_keys (id, organization_id, site_id, public_key, environment) values
  ('a0000000-0000-4000-8000-000000000841', 'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000101', 'cael_pk_a0000000000000000000000000000841', 'production');
insert into public.widget_sessions (id, organization_id, site_id, site_key_id, bootstrap_id, origin, expires_at) values
  ('a0000000-0000-4000-8000-000000000842', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101',
   'a0000000-0000-4000-8000-000000000841', 'f0000000-0000-4000-8000-000000000842', 'https://a.example.test', now() + interval '30 minutes');
insert into public.widget_triggers (id, organization_id, site_id, name, kind, cta_text, conversion_schema_id) values
  ('b0000000-0000-4000-8000-000000000851', 'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101',
   'Tenant B page', 'page', 'Talk to B', 'b0000000-0000-4000-8000-000000000831');

-- Grants and RLS --------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.widget_triggers'::regclass),
  'triggers have RLS');
select ok(not has_table_privilege('anon', 'public.widget_triggers', 'select,insert,update,delete'),
  'anon has no access to triggers');
select ok(not has_function_privilege('anon', 'public.record_widget_page_context(uuid,jsonb,uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.record_widget_page_context(uuid,jsonb,uuid)', 'execute')
  and has_function_privilege('service_role', 'public.record_widget_page_context(uuid,jsonb,uuid)', 'execute'),
  'context recording is service-only');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000824"}';
select lives_ok($$insert into public.widget_triggers
  (id, organization_id, site_id, name, kind, priority, match_path_prefix, match_utm_campaign, cta_text, conversion_schema_id, result_template_key)
  values ('a0000000-0000-4000-8000-000000000851', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101',
    'Pricing campaign', 'page', 50, '/pricing', 'spring', 'Get a quote', 'a0000000-0000-4000-8000-000000000831', 'agency_roi')$$,
  'editor creates a trigger mapped to a schema and a result template key');
select lives_ok($$insert into public.widget_triggers
  (id, organization_id, site_id, name, kind, dwell_seconds, cta_text, result_template_key, quiet_start_hour, quiet_end_hour, time_zone)
  values ('a0000000-0000-4000-8000-000000000852', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101',
    'Dwell', 'dwell', 20, 'Need help?', 'agency_roi', 22, 8, 'Europe/Istanbul')$$,
  'editor creates a dwell trigger with quiet hours');
select throws_ok($$insert into public.widget_triggers
  (organization_id, site_id, name, kind, cta_text, conversion_schema_id)
  values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101',
    'Foreign form', 'page', 'Go', 'b0000000-0000-4000-8000-000000000831')$$,
  '23503', null, 'a form of another tenant cannot be mapped');
select throws_ok($$insert into public.widget_triggers
  (organization_id, site_id, name, kind, cta_text, result_template_key)
  values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'No dwell', 'dwell', 'Go', 'x_key')$$,
  '23514', null, 'a dwell trigger needs its seconds');
select throws_ok($$insert into public.widget_triggers
  (organization_id, site_id, name, kind, cta_text)
  values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'No target', 'page', 'Go')$$,
  '23514', null, 'a trigger must lead to a form or a result template');
select throws_ok($$insert into public.widget_triggers
  (organization_id, site_id, name, kind, cta_text, result_template_key, max_per_window)
  values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'Spam', 'page', 'Go', 'x_key', 10)$$,
  '23514', null, 'frequency cap cannot exceed three per window');
select throws_ok($$insert into public.widget_triggers
  (organization_id, site_id, name, kind, cta_text, result_template_key, quiet_start_hour, quiet_end_hour, time_zone)
  values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'Bad zone', 'page', 'Go', 'x_key', 1, 2, 'Mars/Base')$$,
  '22023', 'invalid_time_zone', 'unknown time zone is rejected');
select throws_ok($$insert into public.widget_triggers
  (organization_id, site_id, name, kind, cta_text, result_template_key)
  values ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101', 'Cross tenant', 'page', 'Go', 'x_key')$$,
  '42501', null, 'editor cannot write into another tenant');
select is((select count(*) from public.widget_triggers), 2::bigint,
  'editor sees only own tenant triggers');

set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000824"}';
select is((select count(*) from public.widget_triggers), 2::bigint, 'viewer reads tenant triggers');
select throws_ok($$insert into public.widget_triggers
  (organization_id, site_id, name, kind, cta_text, result_template_key)
  values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'Viewer', 'page', 'Go', 'x_key')$$,
  '42501', null, 'viewer cannot create a trigger');
update public.widget_triggers set enabled = false where id = 'a0000000-0000-4000-8000-000000000851';
select is((select enabled from public.widget_triggers where id = 'a0000000-0000-4000-8000-000000000851'), true,
  'viewer update changes nothing');

set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000824"}';
select is((select count(*) from public.widget_triggers where organization_id = 'a0000000-0000-4000-8000-000000000001'),
  0::bigint, 'another tenant sees no trigger of tenant A');
reset role;

-- Context recording ------------------------------------------------------------
set local role service_role;
select lives_ok($$select public.record_widget_page_context('a0000000-0000-4000-8000-000000000842',
  '{"path":"/pricing","title":"Pricing [number]","referrerHost":"news.example","utmSource":"google","utmMedium":"cpc","utmCampaign":"spring","campaign":"partner-launch"}',
  'a0000000-0000-4000-8000-000000000851')$$, 'minimised context is recorded with its trigger');
select is((select page_context->>'utmCampaign' from public.widget_sessions where id = 'a0000000-0000-4000-8000-000000000842'),
  'spring', 'campaign is stored');
select is((select page_context->>'title' from public.widget_sessions where id = 'a0000000-0000-4000-8000-000000000842'),
  'Pricing [number]', 'only the masked bounded title is stored');
select throws_ok($$select public.record_widget_page_context('a0000000-0000-4000-8000-000000000842',
  '{"path":"/pricing","utmTerm":"secret keyword"}', null)$$,
  '22023', 'invalid_page_context', 'keys outside the whitelist are refused');
select throws_ok($$select public.record_widget_page_context('a0000000-0000-4000-8000-000000000842',
  '{"path":"/x","utmSource":"ada@example.test"}', null)$$,
  '22023', 'invalid_page_context', 'an email address is refused');
select throws_ok($$select public.record_widget_page_context('a0000000-0000-4000-8000-000000000842',
  '{"path":"/call/+90 555 123 45 67"}', null)$$,
  '22023', 'invalid_page_context', 'a phone number is refused');
select throws_ok($$select public.record_widget_page_context('a0000000-0000-4000-8000-000000000842',
  '{"path":"/pricing"}', 'b0000000-0000-4000-8000-000000000851')$$,
  '42501', 'trigger_denied', 'a trigger of another tenant cannot be attached');
update public.widget_sessions set revoked_at = now() where id = 'a0000000-0000-4000-8000-000000000842';
select throws_ok($$select public.record_widget_page_context('a0000000-0000-4000-8000-000000000842',
  '{"path":"/pricing"}', null)$$,
  '42501', 'session_not_live', 'a revoked session records nothing');
reset role;
select is((select trigger_id from public.widget_sessions where id = 'a0000000-0000-4000-8000-000000000842'),
  'a0000000-0000-4000-8000-000000000851'::uuid, 'session keeps the trigger that opened it');

select * from finish();
rollback;
