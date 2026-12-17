begin;
\ir _support/seed_baseline.psql
select plan(10);

select ok(
  has_function_privilege('authenticated', 'public.record_knowledge_correction(uuid,uuid)', 'execute')
  and not has_function_privilege('anon', 'public.record_knowledge_correction(uuid,uuid)', 'execute'),
  'only signed-in members can record a correction'
);
select ok(
  has_table_privilege('authenticated', 'public.knowledge_corrections', 'select')
  and not has_table_privilege('authenticated', 'public.knowledge_corrections', 'insert,update,delete')
  and not has_table_privilege('anon', 'public.knowledge_corrections', 'select'),
  'members read corrections but never write them directly'
);

insert into public.visitor_identities (id, organization_id, site_id, secret_hash)
values ('c8000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', repeat('q', 43));
insert into public.conversations (id, organization_id, site_id, visitor_id, visitor_message_count)
values ('c8000000-0000-4000-8000-000000000011', 'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', 'c8000000-0000-4000-8000-000000000001', 1);
insert into public.messages (id, organization_id, conversation_id, role, sender_type, client_message_id, body)
values ('c8000000-0000-4000-8000-000000000021', 'a0000000-0000-4000-8000-000000000001',
  'c8000000-0000-4000-8000-000000000011', 'visitor', 'visitor',
  'c8000000-0000-4000-8000-000000000031', 'Kargo ne kadar?');
insert into public.messages (id, organization_id, conversation_id, role, sender_type, reply_to, status, body)
values ('c8000000-0000-4000-8000-000000000022', 'a0000000-0000-4000-8000-000000000001',
  'c8000000-0000-4000-8000-000000000011', 'assistant', 'bot',
  'c8000000-0000-4000-8000-000000000021', 'completed', 'Kargo ücretsizdir.');
insert into public.knowledge_sources (
  id, organization_id, site_id, source_type, name, source_key, status, progress, created_by
) values
  ('c8000000-0000-4000-8000-000000000041', 'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000101', 'faq', 'Kargo ne kadar?', repeat('e', 64), 'pending', 0,
   'a1111111-1111-4111-8111-111111111111'),
  ('c8000000-0000-4000-8000-000000000042', 'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000101', 'manual', 'Not an FAQ', repeat('f', 64), 'pending', 0,
   'a1111111-1111-4111-8111-111111111111');

set local role authenticated;

-- Viewer of tenant A (deny).
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000002"}';
select throws_ok(
  $$ select public.record_knowledge_correction('c8000000-0000-4000-8000-000000000022',
       'c8000000-0000-4000-8000-000000000041') $$,
  '42501', 'permission_denied', 'a viewer cannot record a correction'
);

-- Owner of tenant B (deny: another tenant's message).
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001"}';
select throws_ok(
  $$ select public.record_knowledge_correction('c8000000-0000-4000-8000-000000000022',
       'c8000000-0000-4000-8000-000000000041') $$,
  '42501', 'permission_denied', 'another tenant cannot correct this answer'
);

-- Editor of tenant A.
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000004"}';
select throws_ok(
  $$ select public.record_knowledge_correction('c8000000-0000-4000-8000-000000000021',
       'c8000000-0000-4000-8000-000000000041') $$,
  '42501', 'correction_message_not_found', 'only an assistant answer can be corrected'
);
select throws_ok(
  $$ select public.record_knowledge_correction('c8000000-0000-4000-8000-000000000022',
       'c8000000-0000-4000-8000-000000000042') $$,
  '22023', 'correction_source_invalid', 'the correction must be an FAQ source'
);
select lives_ok(
  $$ select public.record_knowledge_correction('c8000000-0000-4000-8000-000000000022',
       'c8000000-0000-4000-8000-000000000041') $$,
  'an editor records a correction'
);
select is(
  (select count(*) from public.knowledge_corrections
   where message_id = 'c8000000-0000-4000-8000-000000000022'),
  1::bigint, 'the editor sees the correction'
);

-- Tenant B sees nothing of it.
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001"}';
select is((select count(*) from public.knowledge_corrections), 0::bigint,
  'another tenant reads no corrections');

reset role;
delete from public.knowledge_sources where id = 'c8000000-0000-4000-8000-000000000041';
select is((select count(*) from public.knowledge_corrections), 0::bigint,
  'deleting the FAQ source removes its correction');

select * from finish();
rollback;
