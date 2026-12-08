begin;
\ir _support/seed_baseline.psql
select plan(43);

insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after, refreshed_at)
values
  ('a1111111-0000-4000-8000-000000000927', 'a1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a2222222-0000-4000-8000-000000000927', 'a2222222-2222-4222-8222-222222222222', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('b1111111-0000-4000-8000-000000000927', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update set not_after = excluded.not_after, user_id = excluded.user_id;

insert into public.visitor_identities (id, organization_id, site_id, secret_hash)
values ('a0000000-0000-4000-8000-000000000727', 'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', repeat('r', 43));
insert into public.conversations (
  id, organization_id, site_id, visitor_id, visitor_message_count, lead_context, summary
) values (
  'a0000000-0000-4000-8000-000000000737', 'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000000727', 1,
  '{"email":"pilot@example.test","source":"pricing-page"}', 'Pilot connector lead.'
);

-- Keep the test hermetic when a developer database already contains connector
-- fixtures from browser runs. The surrounding transaction restores them.
update public.connector_configs
set enabled = false
where organization_id = 'a0000000-0000-4000-8000-000000000001'
  and kind in ('generic_crm', 'webhook', 'calendar');

update public.connector_jobs
set status = 'dead_letter', last_error_code = 'PGTAP_SUPERSEDED'
where status in ('pending', 'processing', 'retry_wait');

select ok((select bool_and(relrowsecurity) from pg_class where oid in (
  'public.connector_configs'::regclass, 'public.connector_jobs'::regclass,
  'public.connector_runs'::regclass, 'public.external_lead_links'::regclass,
  'public.external_appointments'::regclass
)), 'RLS is enabled on every P2.7 public table');
select ok(not has_table_privilege('anon', 'public.connector_configs', 'select,insert,update,delete')
  and not has_table_privilege('anon', 'public.connector_jobs', 'select,insert,update,delete'),
  'anon has no connector access');
select ok(has_table_privilege('authenticated', 'public.connector_jobs', 'select')
  and not has_table_privilege('authenticated', 'public.connector_jobs', 'insert,update,delete'),
  'authenticated users are read-only on connector jobs');
select ok(has_function_privilege('authenticated',
  'public.configure_connector(uuid,text,text,text,jsonb,text,timestamptz,boolean,uuid,uuid)', 'execute')
  and not has_function_privilege('anon',
  'public.configure_connector(uuid,text,text,text,jsonb,text,timestamptz,boolean,uuid,uuid)', 'execute'),
  'connector configuration is authenticated only');
select ok(has_function_privilege('service_role', 'public.claim_connector_jobs(integer)', 'execute')
  and not has_function_privilege('authenticated', 'public.claim_connector_jobs(integer)', 'execute'),
  'job claim port is service-only');
select ok(not has_table_privilege('authenticated', 'vault.decrypted_secrets', 'select'),
  'authenticated users cannot read decrypted Vault secrets');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000927"}';
select public.configure_connector(
  'a0000000-0000-4000-8000-000000000001', 'generic_crm', 'Pilot CRM',
  'http://127.0.0.1:3213/crm/',
  '{"fields":{"email":"lead.email","need":"dossier.need","source":"source"},"required":["email","need"]}',
  repeat('c', 32), now() + interval '1 day', true, null,
  'a0000000-0000-4000-8000-000000000101'
) as crm_config_id \gset
select ok(:'crm_config_id'::uuid is not null, 'owner configures the generic CRM');
select ok((select row_to_json(cfg)::text not like '%' || repeat('c', 32) || '%'
  from public.connector_configs cfg where id = :'crm_config_id'),
  'public connector config never stores the plaintext secret');
select public.configure_connector(
  'a0000000-0000-4000-8000-000000000001', 'webhook', 'Pilot webhook',
  'http://127.0.0.1:3213/webhook', '{"fields":{},"required":[]}',
  repeat('w', 32), null, true, null, 'a0000000-0000-4000-8000-000000000101'
) as webhook_config_id \gset
select ok(:'webhook_config_id'::uuid is not null, 'owner configures a signed webhook');
select public.configure_connector(
  'a0000000-0000-4000-8000-000000000001', 'calendar', 'Pilot calendar',
  'http://127.0.0.1:3213/calendar/', '{"fields":{},"required":[]}',
  repeat('k', 32), now() - interval '1 minute', true, null,
  'a0000000-0000-4000-8000-000000000101'
) as calendar_config_id \gset
select ok(:'calendar_config_id'::uuid is not null, 'owner configures the calendar with token expiry');
select lives_ok(format($sql$select public.configure_connector(
  'a0000000-0000-4000-8000-000000000001', 'generic_crm', 'Pilot CRM',
  'http://127.0.0.1:3213/crm/',
  '{"fields":{"email":"lead.email"},"required":["email"]}', '', now() + interval '1 day', true,
  %L, 'a0000000-0000-4000-8000-000000000101')$sql$, :'crm_config_id'),
  'config mapping can be corrected without replacing the Vault secret');
select is((select version from public.connector_configs where id = :'crm_config_id'), 2,
  'config update increments its optimistic version');

set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000927"}';
select throws_ok($$select public.configure_connector(
  'a0000000-0000-4000-8000-000000000001', 'webhook', 'Denied',
  'https://hooks.example.test', '{"fields":{},"required":[]}', repeat('x', 32), null, true, null, null)$$,
  '42501', 'connector_permission_denied', 'viewer cannot configure connectors');

set local role service_role;
select public.ensure_default_qualification_rubric(
  'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101'
) as rubric_version_id \gset
select public.record_lead_qualification(
  'a0000000-0000-4000-8000-000000000737', :'rubric_version_id', repeat('7', 64), 80, 'qualified',
  '["QUAL_NEED_CAPTURED","QUAL_BAND_QUALIFIED"]',
  '[{"criterion":"need","field":"need","source":"confirmed_field","value":"Replace manual quoting"}]',
  '{"need":"Replace manual quoting","budget":"Approved","timeline":"This month","authority":"Owner","objections":[],"source":"pricing-page","consent":{"marketing":false,"purposes":[],"receipts":[]}}',
  'Pilot connector lead.', 'human', '["human","booking","quote_request","self_service"]'
) as qualification_id \gset
select ok(:'qualification_id'::uuid is not null, 'service records a qualified lead for connector tests');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000927"}';
select public.route_qualified_lead(:'qualification_id', 'self_service',
  :'qualification_id' || ':self_service') as decision_id \gset
select ok(:'decision_id'::uuid is not null, 'routing the lead creates a durable intent');
select is((select count(*) from public.connector_jobs where qualification_id = :'qualification_id'),
  2::bigint, 'route creates one CRM and one webhook job');
select is((select public.route_qualified_lead(:'qualification_id', 'self_service',
  :'qualification_id' || ':self_service')), :'decision_id'::uuid,
  'duplicate route returns the same decision');
select is((select count(*) from public.connector_jobs where qualification_id = :'qualification_id'),
  2::bigint, 'duplicate route creates no duplicate lead deliveries');
select ok((select bool_and(payload ? 'lead' and payload ? 'dossier' and payload ? 'source')
  from public.connector_jobs where qualification_id = :'qualification_id'),
  'every target receives lead, dossier and source snapshots');

set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000927"}';
select is_empty($$select id from public.connector_jobs$$,
  'another tenant cannot read connector jobs');

set local role service_role;
create temporary table claimed_jobs as select * from public.claim_connector_jobs(20);
select is((select count(*) from claimed_jobs), 2::bigint, 'worker atomically claims both lead jobs');
select id as crm_job_id from claimed_jobs where operation = 'crm_upsert' \gset
select id as webhook_job_id from claimed_jobs where operation = 'webhook_delivery' \gset
select is((select public.fail_connector_job(:'crm_job_id', 'MAPPING_FAILED', false, null, 4)),
  'dead_letter', 'nonretryable mapping failure enters dead letter');
select is((select status from public.connector_jobs where id = :'crm_job_id'), 'dead_letter',
  'mapping failure remains visible for manual retry');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000927"}';
select ok(public.retry_connector_job(:'crm_job_id'), 'owner manually retries the failed mapping job');
select is((select status from public.connector_jobs where id = :'crm_job_id'), 'pending',
  'manual retry returns the job to the queue');
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000927"}';
select throws_ok(format($sql$select public.retry_connector_job(%L)$sql$, :'crm_job_id'),
  '42501', 'connector_retry_permission_denied', 'viewer cannot manually retry a connector');

set local role service_role;
select is((select count(*) from public.claim_connector_jobs(20) where id = :'crm_job_id'),
  1::bigint, 'retried CRM job is claimed once');
select is((select attempt_count from public.connector_jobs where id = :'crm_job_id'), 2,
  'manual retry preserves and increments attempt history');
select ok(public.complete_connector_job(:'crm_job_id', 'crm-contact-1', 200, 8),
  'CRM completion records the authoritative external id');
select is((select external_id from public.external_lead_links
  where qualification_id = :'qualification_id' and target_kind = 'generic_crm'),
  'crm-contact-1', 'lead is linked to its single CRM external id');
select ok(public.complete_connector_job(:'crm_job_id', 'crm-contact-1', 200, 8),
  'completion retry is idempotent');
select is((select count(*) from public.external_lead_links
  where qualification_id = :'qualification_id' and target_kind = 'generic_crm'),
  1::bigint, 'duplicate lead completion creates one external link');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000927"}';
select public.configure_connector(
  'a0000000-0000-4000-8000-000000000001', 'calendar', 'Pilot calendar',
  'http://127.0.0.1:3213/calendar/', '{"fields":{},"required":[]}', '',
  now() + interval '1 day', true, :'calendar_config_id',
  'a0000000-0000-4000-8000-000000000101'
) as active_calendar_config_id \gset
select public.enqueue_calendar_booking(
  :'qualification_id', :'calendar_config_id', 'slot-pilot-1', now() + interval '1 day',
  :'qualification_id' || ':' || :'calendar_config_id' || ':slot-pilot-1'
) as booking_job_id \gset
select ok(:'booking_job_id'::uuid is not null, 'authoritative slot selection queues a booking');
select is((select public.enqueue_calendar_booking(
  :'qualification_id', :'calendar_config_id', 'slot-pilot-1', now() + interval '1 day',
  :'qualification_id' || ':' || :'calendar_config_id' || ':slot-pilot-1')),
  :'booking_job_id'::uuid, 'duplicate appointment request returns the same job');

set local role service_role;
select is((select count(*) from public.claim_connector_jobs(20) where id = :'booking_job_id'),
  1::bigint, 'calendar booking job is claimed once');
select ok(public.complete_connector_job(:'booking_job_id', 'calendar-booking-1', 201, 12),
  'calendar completion records the booking id');
select is((select count(*) from public.external_appointments
  where qualification_id = :'qualification_id'), 1::bigint,
  'duplicate appointment flow creates one appointment');
select is((select external_id from public.external_appointments
  where qualification_id = :'qualification_id'), 'calendar-booking-1',
  'appointment keeps its authoritative external id');
select ok(not has_table_privilege('authenticated', 'public.connector_runs', 'insert,update,delete'),
  'run ledger is append-only to authenticated users');
select ok(not has_table_privilege('service_role', 'public.connector_runs', 'insert,update,delete'),
  'run ledger is append-only to service workers');
select is_empty($$
  select 1
  from pg_constraint
  where conrelid = 'public.external_lead_links'::regclass
    and conname = 'external_lead_links_connector_config_id_external_id_key'
$$, 'a CRM contact id may be linked to more than one qualification');
select ok((select token_expires_at > now() from public.connector_configs
  where id = :'calendar_config_id'), 'calendar token expiry is retained for fail-closed runtime checks');
select is((select secret from public.get_connector_runtime(:'crm_config_id')),
  repeat('c', 32), 'service runtime resolves the secret from Vault');

select * from finish();
rollback;
