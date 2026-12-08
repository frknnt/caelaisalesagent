begin;
\ir _support/seed_baseline.psql
select plan(41);

insert into auth.sessions(id,user_id,created_at,updated_at,aal,not_after,refreshed_at) values
('a1111111-0000-4000-8000-000000000001','a1111111-1111-4111-8111-111111111111',now(),now(),'aal1',now()+interval '1 day',now()),
('a2222222-0000-4000-8000-000000000002','a2222222-2222-4222-8222-222222222222',now(),now(),'aal1',now()+interval '1 day',now()),
('a3333333-0000-4000-8000-000000000003','a3333333-3333-4333-8333-333333333333',now(),now(),'aal1',now()+interval '1 day',now()),
('a5555555-0000-4000-8000-000000000005','a5555555-5555-4555-8555-555555555555',now(),now(),'aal1',now()+interval '1 day',now()),
('b1111111-0000-4000-8000-000000000927','b1111111-1111-4111-8111-111111111111',now(),now(),'aal1',now()+interval '1 day',now())
on conflict(id) do update set not_after=excluded.not_after,user_id=excluded.user_id;

select ok((select bool_and(relrowsecurity) from pg_class where oid in (
  'public.agencies'::regclass,'public.agency_memberships'::regclass,'public.agency_clients'::regclass,
  'public.client_workspace_memberships'::regclass,'public.workspace_templates'::regclass,
  'public.workspace_template_versions'::regclass,'public.site_template_clones'::regclass,
  'public.brand_kits'::regclass,'public.client_approval_requests'::regclass
)), 'RLS is enabled on every P3.1 public table');
select ok(not has_table_privilege('anon','public.agencies','select,insert,update,delete'), 'anon has no agency table access');
select ok(has_table_privilege('authenticated','public.agencies','select') and not has_table_privilege('authenticated','public.agencies','insert,update,delete'), 'authenticated agency tables are RPC-write only');
select ok(not has_table_privilege('authenticated','vault.decrypted_secrets','select'), 'browser role cannot decrypt connector secrets');
select ok(has_function_privilege('authenticated','public.clone_workspace_template(uuid,uuid,text,text)','execute'), 'authenticated clone port is explicit');
select ok(not has_function_privilege('anon','public.clone_workspace_template(uuid,uuid,text,text)','execute'), 'anonymous clone is denied');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';

set local role service_role;
insert into public.organizations(id,name,public_name,slug) values
('c0000000-0000-4000-8000-000000000001','Client C Internal','Client C','client-c');
insert into public.agency_clients(agency_id,organization_id,display_name) values
('a0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','Client C');
insert into public.sites(id,organization_id,name,public_name,widget_title) values
('c0000000-0000-4000-8000-000000000101','c0000000-0000-4000-8000-000000000001','Client C Main','Client C Main','Client C AI');
insert into public.domains(id,organization_id,site_id,hostname) values
('c0000000-0000-4000-8000-000000000201','c0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000101','client-c.example.test');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';

select is((select count(*) from public.agencies), 1::bigint, 'agency owner sees only their agency');
select is((select count(*) from public.agency_clients), 2::bigint, 'agency owner sees both assigned clients');
select is((select count(*) from public.sites), 2::bigint, 'agency owner sees sites across assigned clients');
select ok(exists(select 1 from public.organizations where id='c0000000-0000-4000-8000-000000000001'), 'agency-only access reads the assigned client tenant');
select lives_ok($$update public.domains set is_primary=true where organization_id='c0000000-0000-4000-8000-000000000001'$$, 'agency owner manages assigned client custom domain');
select public.configure_connector(
  'c0000000-0000-4000-8000-000000000001','generic_crm','Client C CRM','http://127.0.0.1:3213/crm/',
  '{"fields":{},"required":[]}',repeat('z',32),now()+interval '1 day',true,null,'c0000000-0000-4000-8000-000000000101'
) as client_c_connector_id \gset
select ok(:'client_c_connector_id'::uuid is not null, 'agency owner configures an assigned client connector');
select is_empty($$select id from public.organizations where id='b0000000-0000-4000-8000-000000000001'$$, 'agency owner cannot cross into another agency client');
select is_empty($$select id from public.connector_configs where organization_id='b0000000-0000-4000-8000-000000000001'$$, 'agency owner cannot read another client connector');

select id as template_id, current_version as template_version from public.workspace_templates limit 1 \gset
select public.clone_workspace_template(:'template_id','a0000000-0000-4000-8000-000000000001','Cloned client site','Cloned client site') as cloned_site_id \gset
select ok(:'cloned_site_id'::uuid is not null, 'agency owner clones a template into the client');
select is((select source_version from public.site_template_clones where site_id=:'cloned_site_id'), :'template_version'::integer, 'clone pins the source version');
select is((select snapshot->>'widgetTitle' from public.site_template_clones where site_id=:'cloned_site_id'), 'Cael AI Assistant', 'clone copies the immutable snapshot');

set local role service_role;
update public.workspace_templates set current_version=2 where id=:'template_id';
insert into public.workspace_template_versions(template_id,version,snapshot)
values(:'template_id',2,'{"widgetTitle":"New template title","locale":"tr-TR","schemaVersion":2}');
select is((select source_version from public.site_template_clones where site_id=:'cloned_site_id'), 1, 'later template publish does not change clone version');
select is((select snapshot->>'widgetTitle' from public.site_template_clones where site_id=:'cloned_site_id'), 'Cael AI Assistant', 'later template publish does not mutate clone snapshot');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select public.upsert_brand_kit('a0000000-0000-4000-8000-000000000001',null,null,'Agency brand','{"accent":"#112233","font":"Inter"}',
  'agency/a0000000-0000-4000-8000-000000000001/logo.svg',null) as agency_brand_id \gset
select public.upsert_brand_kit('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001',null,'Client brand','{"accent":"#445566"}',
  'a0000000-0000-4000-8000-000000000001/_client/logo.svg',null) as client_brand_id \gset
select is(public.resolve_brand_kit('a0000000-0000-4000-8000-000000000001',null)#>>'{tokens,accent}', '#445566', 'client token overrides agency token');
select is(public.resolve_brand_kit('a0000000-0000-4000-8000-000000000001',null)#>>'{tokens,font}', 'Inter', 'brand inheritance keeps missing agency token');
select is(public.resolve_brand_kit('a0000000-0000-4000-8000-000000000001',null)->>'logoPath', 'a0000000-0000-4000-8000-000000000001/_client/logo.svg', 'client white-label asset overrides agency asset');
select throws_ok($$select public.upsert_brand_kit('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001',null,'Bad brand','{}','b0000000-0000-4000-8000-000000000001/_client/leak.svg',null)$$,
  '22023','brand_kit_invalid','white-label asset path cannot cross client scope');

insert into storage.objects(bucket_id,name) values('brand-assets','a0000000-0000-4000-8000-000000000001/_client/logo.svg');
select is((select count(*) from storage.objects where bucket_id='brand-assets'), 1::bigint, 'client editor scope writes its white-label asset');
insert into storage.objects(bucket_id,name) values('brand-assets','agency/a0000000-0000-4000-8000-000000000001/logo.svg');
select lives_ok($$update storage.objects set metadata='{"version":2}' where name='agency/a0000000-0000-4000-8000-000000000001/logo.svg'$$, 'agency owner rotates the agency white-label asset');

set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000927"}';
select is_empty($$select id from public.brand_kits where organization_id='a0000000-0000-4000-8000-000000000001'$$, 'other client cannot read brand kit');
select is_empty($$select name from storage.objects where bucket_id='brand-assets'$$, 'other client cannot read white-label storage assets');
select throws_ok(format($sql$select public.clone_workspace_template(%L,'b0000000-0000-4000-8000-000000000001','Leak site','Leak site')$sql$, :'template_id'),
  '42501','template_clone_permission_denied','another client cannot clone an agency template');

set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000002"}';
select is_empty($$select id from public.organizations where id='c0000000-0000-4000-8000-000000000001'$$, 'client read-only user cannot cross into another agency client');
select is_empty($$select id from public.domains where organization_id='c0000000-0000-4000-8000-000000000001'$$, 'client read-only user cannot see another client custom domain');
select is_empty($$select id from public.connector_configs where organization_id='c0000000-0000-4000-8000-000000000001'$$, 'client read-only user cannot see another client connector');

set local role service_role;
insert into public.client_workspace_memberships(organization_id,user_id,role) values
('a0000000-0000-4000-8000-000000000001','a2222222-2222-4222-8222-222222222222','read_only')
on conflict(organization_id,user_id) do update set role='read_only';
insert into public.client_workspace_memberships(organization_id,user_id,role) values
('a0000000-0000-4000-8000-000000000001','a5555555-5555-4555-8555-555555555555','approver')
on conflict(organization_id,user_id) do update set role='approver';

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select public.request_client_approval('a0000000-0000-4000-8000-000000000001',:'cloned_site_id','template_clone',
  (select id from public.site_template_clones where site_id=:'cloned_site_id'),'Approve cloned workspace') as approval_id \gset
select ok(:'approval_id'::uuid is not null, 'agency owner requests client approval');

set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000002"}';
select is((select count(*) from public.sites where organization_id='a0000000-0000-4000-8000-000000000001'), 2::bigint, 'read-only client sees own client sites');
select throws_ok(format($sql$select public.decide_client_approval(%L,'approved','no')$sql$, :'approval_id'),
  '42501','approval_decision_denied','read-only client cannot approve');
select throws_ok(format($sql$select public.clone_workspace_template(%L,'a0000000-0000-4000-8000-000000000001','Denied','Denied')$sql$, :'template_id'),
  '42501','template_clone_permission_denied','read-only client cannot clone');

set local request.jwt.claims = '{"sub":"a5555555-5555-4555-8555-555555555555","session_id":"a5555555-0000-4000-8000-000000000005"}';
select ok(public.decide_client_approval(:'approval_id','approved','Looks good'), 'client approver approves the request');
select is((select status from public.client_approval_requests where id=:'approval_id'), 'approved', 'approval decision is persisted');

set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select is((select client_count from public.get_agency_portfolio('a0000000-0000-4000-8000-000000000001')), 2::bigint, 'portfolio counts client tenants');
select is((select site_count from public.get_agency_portfolio('a0000000-0000-4000-8000-000000000001')), 3::bigint, 'portfolio counts assigned and cloned sites');
select is((select pending_approval_count from public.get_agency_portfolio('a0000000-0000-4000-8000-000000000001')), 0::bigint, 'portfolio reflects approval completion');

set local role service_role;
select ok(not exists(select 1 from public.connector_configs c join vault.decrypted_secrets s on s.id=c.vault_secret_id where c.organization_id='b0000000-0000-4000-8000-000000000001' and s.decrypted_secret is null), 'connector secrets remain tenant-bound Vault references');

select * from finish();
rollback;
