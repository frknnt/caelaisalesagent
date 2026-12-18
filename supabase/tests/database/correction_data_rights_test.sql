begin;
\ir _support/seed_baseline.psql
select plan(31);

select is((select erasure from private.personal_data_inventory where table_name = 'knowledge_corrections'),
  'delete', 'the inventory describes actual erasure');
select ok(not has_function_privilege('authenticated', 'private.erase_subjects(uuid,uuid[],uuid[],uuid[])', 'execute')
  and not has_function_privilege('anon', 'private.build_subject_export(uuid,uuid[],uuid[])', 'execute'),
  'private functions cannot bypass request authorization');

-- A target visitor, another visitor at the same site and a different tenant.
create temporary table subjects as
select n, organization_id as org, id as site,
  case when n = 3 then 'b1111111-1111-4111-8111-111111111111'::uuid
       else 'a1111111-1111-4111-8111-111111111111'::uuid end as owner_id,
  gen_random_uuid() as visitor, gen_random_uuid() as thread, gen_random_uuid() as question,
  gen_random_uuid() as answer, gen_random_uuid() as faq, gen_random_uuid() as version_id
from generate_series(1, 3) n
join public.sites on id = case when n = 3 then 'b0000000-0000-4000-8000-000000000101'::uuid
  else 'a0000000-0000-4000-8000-000000000101'::uuid end;

insert into public.visitor_identities (id, organization_id, site_id, secret_hash)
select visitor, org, site, repeat(n::text, 43) from subjects;
insert into public.conversations (id, organization_id, site_id, visitor_id, visitor_message_count)
select thread, org, site, visitor, 1 from subjects;
insert into public.messages (id, organization_id, conversation_id, role, sender_type, client_message_id, body)
select question, org, thread, 'visitor', 'visitor', gen_random_uuid(), 'Question ' || n from subjects;
insert into public.messages (id, organization_id, conversation_id, role, sender_type, reply_to, status, body)
select answer, org, thread, 'assistant', 'bot', question, 'completed', 'Answer ' || n from subjects;
insert into public.knowledge_sources (id, organization_id, site_id, source_type, name, source_key, created_by)
select faq, org, site, 'faq', 'Correction ' || n, repeat(n::text, 64), owner_id from subjects;
insert into public.knowledge_sources (organization_id, site_id, source_type, name, source_key, created_by)
select org, site, 'faq', 'Unrelated FAQ', repeat('d', 64), owner_id from subjects where n = 1
returning id as unrelated_id \gset
insert into public.knowledge_corrections (organization_id, site_id, message_id, conversation_id, source_id, created_by)
select org, site, answer, thread, faq, owner_id from subjects;
insert into public.knowledge_versions
  (id, organization_id, site_id, source_id, version_number, content_sha256, input_text, created_by)
select version_id, org, site, faq, 1, repeat('a', 64), 'Pending FAQ ' || n, owner_id from subjects;
insert into public.ingestion_jobs (organization_id, site_id, source_id, version_id, idempotency_key)
select org, site, faq, version_id, repeat(n::text, 64) from subjects;

-- Completed ingestion clears input_text; the actual text now lives in chunks.
insert into public.knowledge_versions
  (organization_id, site_id, source_id, version_number, content_sha256, status, created_by)
select org, site, faq, 2, repeat('b', 64), 'ready', owner_id from subjects where n = 1
returning id as ready_id \gset
insert into public.documents
  (organization_id, site_id, source_id, version_id, title, mime_type, byte_size, content_sha256)
select org, site, faq, :'ready_id', 'FAQ', 'text/plain', 20, repeat('b', 64) from subjects where n = 1
returning id as doc_id \gset
insert into public.chunks
  (organization_id, site_id, source_id, version_id, document_id, ordinal, content, content_sha256)
select org, site, faq, :'ready_id', :'doc_id', i, 'Fragment ' || i, repeat(i::text, 64)
from subjects cross join (values (2), (1)) as parts(i) where n = 1;
update public.knowledge_sources set current_version_id = :'ready_id', status = 'ready',
  publication_status = 'approved', approved_at = now(), approved_by = created_by
where id = (select faq from subjects where n = 1);

-- A version reference restricts ordinary source deletion.
insert into public.agents (organization_id, site_id)
select org, site from subjects where n = 1 returning id as agent_id \gset
insert into public.agent_versions (agent_id, organization_id, site_id, version_number, state,
  agent_name, tone, welcome_message, handoff_policy, provider, model, per_call_cost_limit_micros,
  daily_cost_limit_micros, rate_limit_per_minute, created_by)
select :'agent_id', org, site, 1, 'published', 'Test', 'friendly', 'Welcome to our site',
  'always_offer', 'demo', 'demo-1', 1, 10, 10, owner_id from subjects where n = 1
returning id as agent_version \gset
insert into public.agent_version_sources (version_id, organization_id, site_id, source_id)
select :'agent_version', org, site, faq from subjects where n in (1, 2);

select org, thread, faq, answer from subjects where n = 1 \gset
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select public.create_data_subject_request(:'org', 'access_export', null, :'thread') as access_id \gset
select public.create_data_subject_request(:'org', 'erasure', null, :'thread') as erase_id \gset
select public.verify_data_subject_request(:'access_id', 'email_confirmation');
select public.verify_data_subject_request(:'erase_id', 'email_confirmation');

set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000002"}';
select throws_ok(format('select public.export_data_subject_request(%L)', :'access_id'),
  '42501', 'privacy_officer_required', 'a viewer cannot export corrections');
select throws_ok(format('select public.complete_data_subject_erasure(%L)', :'erase_id'),
  '42501', 'privacy_officer_required', 'a viewer cannot erase corrections');

set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001"}';
select throws_ok(format('select public.export_data_subject_request(%L)', :'access_id'),
  '42501', 'privacy_officer_required', 'other tenant cannot export the subject');
select throws_ok(format('select public.complete_data_subject_erasure(%L)', :'erase_id'),
  '42501', 'privacy_officer_required', 'other tenant cannot erase the subject');

set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select public.export_data_subject_request(:'access_id') as payload \gset
select coalesce(:'payload'::jsonb -> 'knowledge_corrections', '[]') as items \gset

select is(jsonb_array_length(:'items'::jsonb), 1, 'only this visitor has a correction in the export');
select is(:'items'::jsonb #>> '{0,conversation_id}', :'thread', 'conversation linked');
select is(:'items'::jsonb #>> '{0,message_id}', :'answer', 'corrected message linked');
select is(:'items'::jsonb #>> '{0,source,id}', :'faq', 'linked FAQ included');
select is(:'items'::jsonb #>> '{0,source,name}', 'Correction 1', 'FAQ title included');
select is(:'items'::jsonb #>> '{0,source,versions,0,input_text}', 'Pending FAQ 1', 'pending content included');
select is(:'items'::jsonb #> '{0,source,versions,1,chunks}', '["Fragment 1","Fragment 2"]'::jsonb,
  'ingested content in ordinal order');
select ok(:'items' !~ '(created_by|source_key|sha256|a1111111|Correction [23]|Pending FAQ [23]|Unrelated FAQ)',
  'no staff, hashes, other visitor or tenant data');
select public.create_data_subject_export_link(:'access_id', repeat('c', 43), now() + interval '1 day') as link_id \gset
reset role;
set local role service_role;
select is(public.consume_data_subject_export_link(repeat('c', 43)) -> 'knowledge_corrections',
  :'items'::jsonb, 'signed download has the same correction scope');
reset role;
set local role authenticated;
select public.complete_data_subject_erasure(:'erase_id') as result \gset
select is(:'result'::jsonb ->> 'knowledge_corrections', '1', 'one correction erased');
select is(:'result'::jsonb ->> 'knowledge_sources', '1', 'one FAQ erased');
select is(public.complete_data_subject_erasure(:'erase_id'), :'result'::jsonb, 'erasure is idempotent');
reset role;
select is_empty($$select 1 from public.knowledge_corrections where source_id in (select faq from subjects where n = 1)$$,
  'no detached correction');
select is_empty($$select 1 from public.knowledge_sources where id in (select faq from subjects where n = 1)$$,
  'source removed');
select is_empty($$select 1 from public.knowledge_versions where source_id in (select faq from subjects where n = 1)$$,
  'all versions removed');
select is_empty($$select 1 from public.documents where source_id in (select faq from subjects where n = 1)$$,
  'documents removed');
select is_empty($$select 1 from public.chunks where source_id in (select faq from subjects where n = 1)$$,
  'chunks and embeddings removed');
select is_empty($$select 1 from public.ingestion_jobs where source_id in (select faq from subjects where n = 1)$$,
  'ingestion jobs removed');
select is((select array_agg(source_id) from public.agent_version_sources where version_id = :'agent_version'),
  array[(select faq from subjects where n = 2)], 'only the target source is unlinked from the agent');
select is((select count(*) from public.knowledge_corrections k join subjects s
  on k.source_id = s.faq and k.conversation_id = s.thread where n in (2, 3)), 2::bigint,
  'same-site peer and other tenant keep their corrections and FAQ sources');
set local role service_role;
select is(public.consume_data_subject_export_link(repeat('c', 43)) -> 'knowledge_corrections',
  '[]'::jsonb, 'old signed link cannot recover erased corrections');
reset role;
select ok(exists(select 1 from public.knowledge_sources where id = :'unrelated_id'),
  'unrelated FAQ on the same site survives');

-- Retention targets a conversation, not the visitor's entire history.
update public.conversations set last_message_at = now() - interval '400 days',
  created_at = now() - interval '401 days' where id = (select thread from subjects where n = 2);
insert into public.conversations (organization_id, site_id, visitor_id)
select org, site, visitor from subjects where n = 2 returning id as fresh_id \gset
set local role service_role;
create temporary table retention_result as select * from public.run_retention('daily:correction-test');
reset role;
select ok(not exists(select 1 from public.knowledge_sources where id = (select faq from subjects where n = 2)),
  'retention removes the expired conversation FAQ');
select ok(exists(select 1 from public.conversations where id = :'fresh_id'),
  'retention keeps the same visitor’s recent conversation');
select ok(exists(select 1 from public.knowledge_corrections where source_id = (select faq from subjects where n = 3)),
  'another tenant’s fresh FAQ remains linked');
select * from finish();
rollback;
