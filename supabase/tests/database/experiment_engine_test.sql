-- P5.2 experiment engine: sticky assignment, event leakage, sample guard,
-- version freeze, pause/rollback, human-approved winner and tenant isolation.
begin;
\ir _support/seed_baseline.psql
select plan(60);

-- Structure, RLS and grants ------------------------------------------------------
select ok((select bool_and(relrowsecurity) from pg_class where oid in (
  'public.experiments'::regclass,'public.experiment_variants'::regclass,
  'public.experiment_assignments'::regclass,'public.experiment_exposures'::regclass,
  'public.experiment_conversions'::regclass,'public.experiment_decisions'::regclass)), 'all experiment tables have RLS');
select ok(not has_table_privilege('anon','public.experiments','select,insert,update,delete'), 'anon has no experiment privileges');
select ok(has_table_privilege('authenticated','public.experiments','select')
  and not has_table_privilege('authenticated','public.experiments','insert,update,delete')
  and not has_table_privilege('authenticated','public.experiment_assignments','insert,update,delete'), 'authenticated is read-only on experiment tables');
select ok(not has_table_privilege('service_role','public.experiment_conversions','insert,update,delete'), 'even service_role writes ledgers only through RPCs');
select ok(has_function_privilege('service_role','public.assign_experiment_variant(uuid,uuid,uuid,uuid)','execute')
  and not has_function_privilege('authenticated','public.assign_experiment_variant(uuid,uuid,uuid,uuid)','execute')
  and not has_function_privilege('anon','public.assign_experiment_variant(uuid,uuid,uuid,uuid)','execute'), 'serving assignment is service-only');
select ok(has_function_privilege('authenticated','public.approve_experiment_winner(uuid,uuid,text,boolean)','execute')
  and not has_function_privilege('service_role','public.approve_experiment_winner(uuid,uuid,text,boolean)','execute')
  and not has_function_privilege('anon','public.approve_experiment_winner(uuid,uuid,text,boolean)','execute'), 'winner approval needs a signed-in human');
select ok(not has_function_privilege('authenticated','private.require_experiment_actor(uuid,text[])','execute')
  and not has_function_privilege('authenticated','private.experiment_sample(uuid)','execute'), 'private experiment helpers are not callable');
select is((select erasure from private.personal_data_inventory where table_name='experiment_assignments'),'anonymize','assignments are in the privacy inventory');
select is(private.experiment_bucket('0123456789abcdef0123456789abcdef','session','e5200000-0000-4000-8000-000000000001'),3789,
  'DB bucket matches the TypeScript reference implementation');

-- Fixtures: one visitor with two widget sessions -----------------------------------
insert into public.site_keys(id,organization_id,site_id,public_key,environment) values
  ('e5200000-0000-4000-8000-000000000a01','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','cael_pk_e5200000000040008000000000000a01','production');
insert into public.widget_sessions(id,organization_id,site_id,site_key_id,bootstrap_id,origin,expires_at) values
  ('e5200000-0000-4000-8000-000000000b01','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','e5200000-0000-4000-8000-000000000a01','e5200000-0000-4000-8000-000000000c01','https://tenant-a.example.test',now()+interval '30 minutes'),
  ('e5200000-0000-4000-8000-000000000b02','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','e5200000-0000-4000-8000-000000000a01','e5200000-0000-4000-8000-000000000c02','https://tenant-a.example.test',now()+interval '30 minutes');
insert into public.visitor_identities(id,organization_id,site_id,secret_hash) values
  ('e5200000-0000-4000-8000-000000000d01','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
insert into public.visitor_sessions(organization_id,site_id,widget_session_id,visitor_id,resumed) values
  ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','e5200000-0000-4000-8000-000000000b01','e5200000-0000-4000-8000-000000000d01',false),
  ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','e5200000-0000-4000-8000-000000000b02','e5200000-0000-4000-8000-000000000d01',true);

-- Service lifecycle ----------------------------------------------------------------
set local role service_role;
select ok(public.create_experiment('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'p52-budget','Budget question copy','p52budget','qualified',
  '[{"key":"control","name":"Control","isControl":true,"weight":5000},
    {"key":"short","name":"Short label","weight":5000,"config":{"label":"What budget do you have in mind?"}}]',
  'Shorter budget copy raises qualified leads',null,array['completion','booking'],30) is not null, 'draft experiment is created');
select throws_ok($$select public.create_experiment('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'bad-config','Bad config','budget','qualified',
  '[{"key":"control","name":"Control","isControl":true,"weight":5000},
    {"key":"script","name":"Script","weight":5000,"config":{"html":"<script>"}}]')$$,
  '22023','experiment_variant_config_invalid','variant config only accepts question copy keys');
select throws_ok($$select public.create_experiment('a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000101',
  'cross','Cross tenant','budget','qualified',
  '[{"key":"control","name":"Control","isControl":true,"weight":5000},{"key":"b","name":"B","weight":5000}]')$$,
  '42501','experiment_tenant_denied','an experiment cannot target another tenant''s site');
select throws_ok($$select * from public.assign_experiment_variant('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'e5200000-0000-4000-8000-000000000001',(select id from public.experiments where experiment_key='p52-budget'))$$,
  '55000','experiment_not_running','a draft experiment never serves traffic');
select lives_ok($$select public.start_experiment((select id from public.experiments where experiment_key='p52-budget'))$$, 'experiment starts');
select ok((select status='running' and config_hash is not null from public.experiments where experiment_key='p52-budget'), 'started version is frozen with a config hash');

-- Version freeze (checked as the table owner so grants cannot hide the guard) --------
reset role;
select throws_ok($$update public.experiment_variants set weight=6000 where variant_key='short'
  and experiment_id=(select id from public.experiments where experiment_key='p52-budget')$$,
  '55000','experiment_version_frozen','variant weights are frozen after start');
select throws_ok($$update public.experiments set target_field_key='p52timeline' where experiment_key='p52-budget'$$,
  '55000','experiment_version_frozen','the target question is frozen after start');
select throws_ok($$insert into public.experiment_variants(experiment_id,organization_id,variant_key,name,weight)
  values((select id from public.experiments where experiment_key='p52-budget'),'a0000000-0000-4000-8000-000000000001','late','Late',0)$$,
  '55000','experiment_version_frozen','no variant can be added after start');
select throws_ok($$delete from public.experiments where experiment_key='p52-budget'$$,
  '55000','experiment_version_frozen','a started version cannot be deleted');
set local role service_role;
select ok(public.create_experiment('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'p52-budget','Budget copy v2','p52budget','qualified',
  '[{"key":"control","name":"Control","isControl":true,"weight":5000},{"key":"long","name":"Long","weight":5000,"config":{"helpText":"Approximate is fine"}}]') is not null, 'a change is created as a new draft');
select is((select max(version) from public.experiments where experiment_key='p52-budget'),2,'the new draft gets the next version');
select throws_ok($$select public.start_experiment((select id from public.experiments where experiment_key='p52-budget' and version=2))$$,
  '23505',null,'only one version of an experiment can be live');

-- Sticky assignment ------------------------------------------------------------------
select is((select serve_reason from public.assign_experiment_variant('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'e5200000-0000-4000-8000-000000000001',(select id from public.experiments where experiment_key='p52-budget' and version=1))),'assigned','first exposure assigns a variant');
select is((select variant_key from public.assign_experiment_variant('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'e5200000-0000-4000-8000-000000000001',(select id from public.experiments where experiment_key='p52-budget' and version=1))),
  (select v.variant_key from public.experiment_assignments a join public.experiment_variants v on v.id=a.variant_id
    where a.subject_id='e5200000-0000-4000-8000-000000000001'),'repeat request returns the same variant');
select is((select count(*) from public.experiment_assignments where subject_id='e5200000-0000-4000-8000-000000000001'),1::bigint,'one subject holds exactly one assignment');
select is((select variant_key from public.assign_experiment_variant('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'e5200000-0000-4000-8000-000000000b01',(select id from public.experiments where experiment_key='p52-budget' and version=1))),
  (select variant_key from public.assign_experiment_variant('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'e5200000-0000-4000-8000-000000000b02',(select id from public.experiments where experiment_key='p52-budget' and version=1))),
  'a known visitor keeps one variant across sessions');
select is((select count(*) from public.experiment_assignments where subject_kind='visitor' and subject_id='e5200000-0000-4000-8000-000000000d01'),1::bigint,'the visitor has one assignment and two exposures');
select throws_ok($$select * from public.assign_experiment_variant('b0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000101',
  'e5200000-0000-4000-8000-000000000002',(select id from public.experiments where experiment_key='p52-budget' and version=1))$$,
  '42501','experiment_tenant_denied','another tenant cannot be served or assigned');
select ok((select count(*) = 2 and min(n) >= 60 from (select count(*) n from (
  select (public.assign_experiment_variant('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
    md5('p52-' || i)::uuid,(select id from public.experiments where experiment_key='p52-budget' and version=1))).variant_key k
  from generate_series(1,200) i) s group by k) c), 'deterministic hashing splits 200 subjects close to the 50/50 weights');

-- Event leakage ------------------------------------------------------------------------
select public.record_analytics_event('e5200000-0000-4000-8000-000000000e01','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'lead','e5200000-0000-4000-8000-000000000001',null,'inline',null,null,'{"qualified":true}',now()+interval '1 minute');
select public.record_analytics_event('e5200000-0000-4000-8000-000000000e02','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'booking','e5200000-0000-4000-8000-000000000001',null,'inline',null,null,'{}',now()+interval '2 minutes');
select public.record_analytics_event('e5200000-0000-4000-8000-000000000e03','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'lead','e5200000-0000-4000-8000-000000000001',null,'inline',null,null,'{"qualified":true}',now()-interval '1 minute');
select public.record_analytics_event('e5200000-0000-4000-8000-000000000e04','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'lead','e5200000-0000-4000-8000-000000000099',null,'inline',null,null,'{"qualified":true}',now()+interval '1 minute');
select public.record_analytics_event('e5200000-0000-4000-8000-000000000e05','b0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000101',
  'lead','e5200000-0000-4000-8000-000000000001',null,'inline',null,null,'{"qualified":true}',now()+interval '1 minute');
select public.record_crm_outcome('e5200000-0000-4000-8000-000000000f01','a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',null,
  'p52-deal',null,null,'e5200000-0000-4000-8000-000000000001',null,null,'crm_pull','snapshot','won','Won','won',null,null,90000,'TRY',now()+interval '3 minutes');
select is(public.sync_experiment_conversions((select id from public.experiments where experiment_key='p52-budget' and version=1)),3,
  'qualified, booking and revenue of the exposed session are attributed');
select is(public.sync_experiment_conversions((select id from public.experiments where experiment_key='p52-budget' and version=1)),0,'attribution is idempotent');
select is((select count(*) from public.experiment_conversions where source_ref='e5200000-0000-4000-8000-000000000e03'),0::bigint,'an event before exposure is not attributed');
select is((select count(*) from public.experiment_conversions where source_ref='e5200000-0000-4000-8000-000000000e04'),0::bigint,'an unexposed session is not attributed');
select is((select count(*) from public.experiment_conversions where source_ref='e5200000-0000-4000-8000-000000000e05'),0::bigint,'another tenant''s event with the same session id is not attributed');
select is((select count(distinct c.variant_id) from public.experiment_conversions c where c.experiment_id=(select id from public.experiments where experiment_key='p52-budget' and version=1)),1::bigint,'conversions land only on the assigned variant');
select is((select c.variant_id from public.experiment_conversions c where c.metric='revenue' and c.experiment_id=(select id from public.experiments where experiment_key='p52-budget' and version=1)),
  (select a.variant_id from public.experiment_assignments a where a.subject_id='e5200000-0000-4000-8000-000000000001' and a.experiment_id=(select id from public.experiments where experiment_key='p52-budget' and version=1)),'revenue follows the assignment, not the caller');
select is((select sum(qualified) from public.experiment_variant_stats((select id from public.experiments where experiment_key='p52-budget' and version=1))),1::numeric,'stats count one qualified subject');

-- Second experiment for sample guard, pause and rollback -------------------------------
select public.create_experiment('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'p52-timeline','Timeline question copy','p52timeline','revenue',
  '[{"key":"control","name":"Control","isControl":true,"weight":5000},{"key":"chips","name":"Chips","weight":5000,"config":{"label":"When do you want to start?"}}]',
  '',null,array['completion'],500);
select public.start_experiment((select id from public.experiments where experiment_key='p52-timeline'));
select count(*) from public.assign_experiment_variant('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'e5200000-0000-4000-8000-000000000003',(select id from public.experiments where experiment_key='p52-timeline'));

reset role;
select is((select bucket from public.experiment_assignments where subject_id='e5200000-0000-4000-8000-000000000001'),
  private.experiment_bucket((select assignment_salt from public.experiments where experiment_key='p52-budget' and version=1),'session','e5200000-0000-4000-8000-000000000001'),
  'assignment uses the deterministic hash bucket');
insert into auth.sessions(id,user_id,created_at,updated_at,aal,not_after,refreshed_at) values
  ('e5200000-0000-4000-8000-000000000901','a1111111-1111-4111-8111-111111111111',now(),now(),'aal1',now()+interval '1 day',now()),
  ('e5200000-0000-4000-8000-000000000902','a4444444-4444-4444-8444-444444444444',now(),now(),'aal1',now()+interval '1 day',now()),
  ('e5200000-0000-4000-8000-000000000903','a2222222-2222-4222-8222-222222222222',now(),now(),'aal1',now()+interval '1 day',now()),
  ('e5200000-0000-4000-8000-000000000904','b1111111-1111-4111-8111-111111111111',now(),now(),'aal1',now()+interval '1 day',now())
on conflict(id) do update set not_after=excluded.not_after;

set local role authenticated;
set local request.jwt.claims='{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"e5200000-0000-4000-8000-000000000902"}';
select throws_ok($$select public.approve_experiment_winner((select id from public.experiments where experiment_key='p52-budget' and version=1),
  (select id from public.experiment_variants where variant_key='short' and experiment_id=(select id from public.experiments where experiment_key='p52-budget' and version=1)),'Editor tries to publish',true)$$,
  '42501','experiment_permission_denied','an editor cannot publish a winner');
select lives_ok($$select public.set_experiment_paused((select id from public.experiments where experiment_key='p52-timeline'),true,'Copy review')$$,'an editor can pause');
select is((select status from public.experiments where experiment_key='p52-timeline'),'paused','paused status is stored');

set local request.jwt.claims='{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"e5200000-0000-4000-8000-000000000901"}';
select throws_ok($$select public.approve_experiment_winner((select id from public.experiments where experiment_key='p52-timeline'),
  (select id from public.experiment_variants where variant_key='chips' and experiment_id=(select id from public.experiments where experiment_key='p52-timeline')),'Looks better already',true)$$,
  '55000','experiment_sample_insufficient','low sample blocks publishing a winner');
select throws_ok($$select public.approve_experiment_winner((select id from public.experiments where experiment_key='p52-budget' and version=1),
  (select id from public.experiment_variants where variant_key='short' and experiment_id=(select id from public.experiments where experiment_key='p52-budget' and version=1)),'Ship it',false)$$,
  '22023','experiment_approval_note_required','approval must acknowledge the confidence note');
select lives_ok($$select public.approve_experiment_winner((select id from public.experiments where experiment_key='p52-budget' and version=1),
  (select id from public.experiment_variants where variant_key='short' and experiment_id=(select id from public.experiments where experiment_key='p52-budget' and version=1)),'Reviewed results and uncertainty; publishing short copy',true)$$,'owner publishes after the sample guard passes');
select ok((select status='completed' and winner_approved_by='a1111111-1111-4111-8111-111111111111'
  from public.experiments where experiment_key='p52-budget' and version=1), 'winner approval records the human approver');
select ok((select (sample_snapshot ->> 'short')::int >= 30 from public.experiment_decisions where action='approve_winner' and experiment_id=(select id from public.experiments where experiment_key='p52-budget' and version=1)), 'approval audit stores the sample snapshot');
select throws_ok($$select public.set_experiment_paused((select id from public.experiments where experiment_key='p52-budget' and version=1),true,null)$$,
  '55000','experiment_transition_invalid','a completed experiment cannot change again');
select throws_ok($$select public.rollback_experiment((select id from public.experiments where experiment_key='p52-timeline'),'')$$,
  '22023','experiment_reason_required','rollback needs a reason');
select lives_ok($$select public.rollback_experiment((select id from public.experiments where experiment_key='p52-timeline'),'Copy confused visitors')$$,'owner rolls back');
select throws_ok($$insert into public.experiments(organization_id,site_id,experiment_key,name,target_field_key,primary_metric)
  values('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101','direct','Direct','budget','qualified')$$,
  '42501','permission denied for table experiments','members cannot write experiments directly');

set local request.jwt.claims='{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"e5200000-0000-4000-8000-000000000903"}';
select throws_ok($$select public.create_experiment('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'viewer-made','Viewer','budget','qualified','[{"key":"control","name":"Control","isControl":true,"weight":5000},{"key":"b","name":"B","weight":5000}]')$$,
  '42501','experiment_permission_denied','a viewer cannot create experiments');
select ok((select count(*) from public.experiments where organization_id='a0000000-0000-4000-8000-000000000001') >= 3,'own tenant member reads experiments');

set local request.jwt.claims='{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"e5200000-0000-4000-8000-000000000904"}';
select is((select count(*) from public.experiments where organization_id='a0000000-0000-4000-8000-000000000001'),0::bigint,'other tenant reads no experiments');
select is((select count(*) from public.experiment_assignments),0::bigint,'other tenant reads no assignments');
select throws_ok($$select public.sync_experiment_conversions((select id from public.experiments where experiment_key='p52-timeline'))$$,
  '42501','experiment_not_found','other tenant cannot even resolve the experiment');

-- Serving after decisions ------------------------------------------------------------
set local request.jwt.claims='{}';
set local role service_role;
select is((select serve_reason || ':' || variant_key from public.assign_experiment_variant('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'e5200000-0000-4000-8000-000000000004',(select id from public.experiments where experiment_key='p52-budget' and version=1))),'published:short',
  'a published winner is served to everyone');
select is((select serve_reason || ':' || variant_key from public.assign_experiment_variant('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000101',
  'e5200000-0000-4000-8000-000000000005',(select id from public.experiments where experiment_key='p52-timeline'))),'rolled_back:control',
  'a rolled back experiment serves the current question');
select is((select count(*) from public.experiment_assignments where subject_id in ('e5200000-0000-4000-8000-000000000004','e5200000-0000-4000-8000-000000000005')),0::bigint,
  'published and rolled back experiments create no new assignments');

-- Erasure cuts the visitor link and keeps the counts ----------------------------------
reset role;
delete from public.visitor_identities where id='e5200000-0000-4000-8000-000000000d01';
select is((select count(*) from public.experiment_assignments where subject_id='e5200000-0000-4000-8000-000000000d01'),0::bigint,'visitor erasure removes the subject link');

set local role anon;
select throws_ok($$select count(*) from public.experiments$$,'42501','permission denied for table experiments','anonymous experiment read is denied');

select * from finish();
rollback;
