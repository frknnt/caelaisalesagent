begin;
\ir _support/seed_baseline.psql
select plan(25);

-- Reserve one seat for the extra member exercised inside this transaction.
select public.set_entitlement_override('a0000000-0000-4000-8000-000000000001',
  'seat',null,7,0,'MEMBERSHIP_FIXTURE');

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  '00000000-0000-0000-0000-000000000000',
  'a6666666-6666-4666-8666-666666666666', 'authenticated', 'authenticated',
  'qualification-sales@example.test', extensions.crypt('CaelTest!2026', extensions.gen_salt('bf')),
  now(), '{"provider":"email","providers":["email"]}',
  '{"display_name":"Qualification Sales"}', now(), now()
) on conflict (id) do nothing;
insert into public.memberships (organization_id, user_id, role)
values ('a0000000-0000-4000-8000-000000000001', 'a6666666-6666-4666-8666-666666666666', 'sales')
on conflict (organization_id, user_id) do update set role = excluded.role;
insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after, refreshed_at)
values
  ('a6666666-0000-4000-8000-000000000006', 'a6666666-6666-4666-8666-666666666666', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a2222222-0000-4000-8000-000000000926', 'a2222222-2222-4222-8222-222222222222', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('b1111111-0000-4000-8000-000000000926', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update set not_after = excluded.not_after, user_id = excluded.user_id;

insert into public.visitor_identities (id, organization_id, site_id, secret_hash)
values ('a0000000-0000-4000-8000-000000000626', 'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', repeat('q', 43));
insert into public.conversations (
  id, organization_id, site_id, visitor_id, visitor_message_count, lead_context, summary
) values (
  'a0000000-0000-4000-8000-000000000636', 'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000000626', 1,
  '{"intent":"Replace manual quoting","source":"pricing-page"}',
  'Model says budget is approved, but this is not evidence.'
);

select ok((select bool_and(relrowsecurity) from pg_class where oid in (
  'public.qualification_rubrics'::regclass,
  'public.qualification_rubric_versions'::regclass,
  'public.lead_qualifications'::regclass,
  'public.lead_route_decisions'::regclass
)), 'RLS is enabled on every P2.6 table');
select ok(not has_table_privilege('anon', 'public.lead_qualifications', 'select,insert,update,delete')
  and not has_table_privilege('anon', 'public.lead_route_decisions', 'select,insert,update,delete'),
  'anon has no qualification or route access');
select ok(has_table_privilege('authenticated', 'public.lead_qualifications', 'select')
  and not has_table_privilege('authenticated', 'public.lead_qualifications', 'insert,update,delete'),
  'authenticated is read-only on qualification snapshots');
select ok(not has_function_privilege('authenticated', 'public.record_lead_qualification(uuid,uuid,text,integer,text,jsonb,jsonb,jsonb,text,text,jsonb)', 'execute')
  and has_function_privilege('service_role', 'public.record_lead_qualification(uuid,uuid,text,integer,text,jsonb,jsonb,jsonb,text,text,jsonb)', 'execute'),
  'qualification write port is service-only');
select ok(has_function_privilege('authenticated', 'public.route_qualified_lead(uuid,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.route_qualified_lead(uuid,text,text)', 'execute'),
  'only authenticated users may request an allowed route');

set local role service_role;
select public.ensure_default_qualification_rubric(
  'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101'
) as rubric_version_id \gset
select ok(:'rubric_version_id'::uuid is not null, 'default published rubric is created');
select lives_ok($$select public.ensure_default_qualification_rubric(
  'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101'
)$$, 'rubric creation is idempotent');
select is((select count(*) from public.qualification_rubrics where rubric_key = 'cael-default'),
  1::bigint, 'one rubric aggregate exists');
select is((select count(*) from public.qualification_rubric_versions where status = 'published'),
  1::bigint, 'one immutable published version exists');
select is((select sum((criterion->>'weight')::integer) from public.qualification_rubric_versions,
  jsonb_array_elements(criteria) criterion where id = :'rubric_version_id'), 100::bigint,
  'criteria weights total one hundred');

select public.record_lead_qualification(
  'a0000000-0000-4000-8000-000000000636', :'rubric_version_id', repeat('a', 64), 30, 'developing',
  '["QUAL_NEED_CAPTURED","QUAL_BUDGET_MISSING","QUAL_BAND_DEVELOPING","ROUTE_SELF_SERVICE_RECOMMENDED"]',
  '[{"criterion":"need","field":"intent","source":"lead_context","value":"Replace manual quoting"}]',
  '{"need":"Replace manual quoting","budget":null,"timeline":null,"authority":null,"objections":[],"source":"pricing-page","consent":{"marketing":false,"purposes":[],"receipts":[]}}',
  'Model says budget is approved, but this is not evidence.', 'self_service', '["self_service","human"]'
) as qualification_id \gset
select is((select score from public.lead_qualifications where id = :'qualification_id'), 30::smallint,
  'stored score matches deterministic evidence');
select ok(not ((select evidence from public.lead_qualifications where id = :'qualification_id') @>
  '[{"value":"Model says budget is approved, but this is not evidence."}]'::jsonb),
  'LLM narrative is not stored as evidence');
select ok((select narrative_summary like 'Model says%' from public.lead_qualifications where id = :'qualification_id'),
  'LLM narrative remains a separate display-only field');
select lives_ok(format($sql$select public.record_lead_qualification(
  'a0000000-0000-4000-8000-000000000636', %L, repeat('a', 64), 30, 'developing',
  '["QUAL_NEED_CAPTURED"]', '[]', '{}', '', 'self_service', '["self_service"]')$sql$,
  :'rubric_version_id'), 'same qualification input is idempotent');
select is((select count(*) from public.lead_qualifications), 1::bigint,
  'idempotent qualification retry creates no duplicate');
select throws_ok(format($sql$select public.record_lead_qualification(
  'b0000000-0000-4000-8000-000000000301', %L, repeat('b', 64), 90, 'qualified',
  '[]', '[]', '{}', '', 'human', '["human"]')$sql$, :'rubric_version_id'),
  '42501', 'qualification_target_denied', 'cross-tenant qualification is denied');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000926"}';
select is((select count(*) from public.lead_qualifications), 1::bigint,
  'tenant viewer may read the dossier');
select throws_ok(format($sql$select public.route_qualified_lead(%L, 'self_service', %L)$sql$,
  :'qualification_id', :'qualification_id' || ':self_service'),
  '42501', 'route_permission_denied', 'viewer cannot route a lead');
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000926"}';
select is_empty($$select id from public.lead_qualifications$$,
  'another tenant cannot read qualification evidence');
select is_empty($$select id from public.lead_route_decisions$$,
  'another tenant cannot read route decisions');

set local request.jwt.claims = '{"sub":"a6666666-6666-4666-8666-666666666666","session_id":"a6666666-0000-4000-8000-000000000006"}';
select public.route_qualified_lead(:'qualification_id', 'self_service',
  :'qualification_id' || ':self_service') as decision_id \gset
select ok(:'decision_id'::uuid is not null, 'sales records an allowed route');
select is((select public.route_qualified_lead(:'qualification_id', 'self_service',
  :'qualification_id' || ':self_service')), :'decision_id'::uuid,
  'same route request returns the same decision');
select throws_ok(format($sql$select public.route_qualified_lead(%L, 'human', %L)$sql$,
  :'qualification_id', :'qualification_id' || ':self_service'),
  '40001', 'route_idempotency_conflict', 'one idempotency key cannot select a different route');
select is((select count(*) from public.lead_route_decisions), 1::bigint,
  'route idempotency creates no duplicate');
select throws_ok(format($sql$select public.route_qualified_lead(%L, 'nurture', %L)$sql$,
  :'qualification_id', :'qualification_id' || ':nurture'),
  '42501', 'route_not_allowed', 'nurture is denied without marketing consent');

select * from finish();
rollback;
