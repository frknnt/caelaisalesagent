begin;
\ir _support/seed_baseline.psql
select plan(11);

select ok(
  has_function_privilege('authenticated', 'public.delete_knowledge_sources(uuid,uuid[])', 'execute')
  and not has_function_privilege('anon', 'public.delete_knowledge_sources(uuid,uuid[])', 'execute')
  and not has_function_privilege('anon', 'public.knowledge_source_sizes(uuid)', 'execute'),
  'only signed-in members can list sizes or delete sources'
);

insert into public.knowledge_sources (
  id, organization_id, site_id, source_type, name, source_key, status, progress, created_by
) values
  ('c7000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000101', 'manual', 'Bulk one', repeat('7', 64), 'ready', 100,
   'a1111111-1111-4111-8111-111111111111'),
  ('c7000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000101', 'faq', 'Bulk two', repeat('8', 64), 'ready', 100,
   'a1111111-1111-4111-8111-111111111111');
insert into public.knowledge_versions (
  id, organization_id, site_id, source_id, version_number, content_sha256, status, created_by
) values ('c7000000-0000-4000-8000-000000000011', 'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', 'c7000000-0000-4000-8000-000000000001', 1,
  repeat('a', 64), 'ready', 'a1111111-1111-4111-8111-111111111111');
update public.knowledge_sources set current_version_id = 'c7000000-0000-4000-8000-000000000011'
where id = 'c7000000-0000-4000-8000-000000000001';
insert into public.documents (
  id, organization_id, site_id, source_id, version_id, title, mime_type, byte_size,
  content_sha256, storage_bucket, storage_path, malware_status
) values ('c7000000-0000-4000-8000-000000000021', 'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', 'c7000000-0000-4000-8000-000000000001',
  'c7000000-0000-4000-8000-000000000011', 'Bulk one', 'text/plain', 12, repeat('b', 64),
  'knowledge-sources', 'a/b/bulk-one.txt', 'clean');
insert into public.chunks (
  organization_id, site_id, source_id, version_id, document_id, ordinal, content, content_sha256
) values
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101',
   'c7000000-0000-4000-8000-000000000001', 'c7000000-0000-4000-8000-000000000011',
   'c7000000-0000-4000-8000-000000000021', 0, 'Merhaba', repeat('c', 64)),
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101',
   'c7000000-0000-4000-8000-000000000001', 'c7000000-0000-4000-8000-000000000011',
   'c7000000-0000-4000-8000-000000000021', 1, 'dünya', repeat('d', 64));

set local role authenticated;

-- Viewer of tenant A: sees sizes, cannot delete.
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000002"}';
select is(
  (select character_count || '/' || chunk_count from public.knowledge_source_sizes('a0000000-0000-4000-8000-000000000001')
   where source_id = 'c7000000-0000-4000-8000-000000000001'),
  '12/2',
  'a member sees the size of the current version'
);
select throws_ok(
  $$ select public.delete_knowledge_sources('a0000000-0000-4000-8000-000000000001',
       array['c7000000-0000-4000-8000-000000000001']::uuid[]) $$,
  '42501', 'permission_denied', 'a viewer cannot delete sources'
);

-- Sales of tenant A (deny).
set local request.jwt.claims = '{"sub":"a5555555-5555-4555-8555-555555555555","session_id":"a5555555-0000-4000-8000-000000000005"}';
select throws_ok(
  $$ select public.delete_knowledge_sources('a0000000-0000-4000-8000-000000000001',
       array['c7000000-0000-4000-8000-000000000001']::uuid[]) $$,
  '42501', 'permission_denied', 'sales cannot delete sources'
);

-- Owner of tenant B: sees no sizes of A and cannot delete there.
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001"}';
select is(
  (select count(*) from public.knowledge_source_sizes('a0000000-0000-4000-8000-000000000001')),
  0::bigint, 'another tenant sees no sizes'
);
select throws_ok(
  $$ select public.delete_knowledge_sources('b0000000-0000-4000-8000-000000000001',
       array['c7000000-0000-4000-8000-000000000001']::uuid[]) $$,
  '42501', 'knowledge_source_not_found', 'a source of another tenant is not found'
);

-- Editor of tenant A (allow).
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000004"}';
select throws_ok(
  $$ select public.delete_knowledge_sources('a0000000-0000-4000-8000-000000000001', '{}'::uuid[]) $$,
  '22023', 'knowledge_selection_invalid', 'an empty selection is refused'
);
select is(
  public.delete_knowledge_sources('a0000000-0000-4000-8000-000000000001',
    array['c7000000-0000-4000-8000-000000000001', 'c7000000-0000-4000-8000-000000000002']::uuid[]),
  '{"deleted": 2, "storage_paths": ["a/b/bulk-one.txt"]}'::jsonb,
  'an editor deletes both and gets the stored file back'
);
select is(
  (select count(*) from public.chunks where source_id = 'c7000000-0000-4000-8000-000000000001'),
  0::bigint, 'chunks go with the source'
);

reset role;
-- A source a saved agent version lists cannot be deleted.
insert into public.knowledge_sources (
  id, organization_id, site_id, source_type, name, source_key, status, progress,
  created_by, publication_status, approved_at, approved_by, freshness_checked_at, fresh_until
) values ('c7000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', 'manual', 'Bulk in use', repeat('9', 64), 'ready', 100,
  'a1111111-1111-4111-8111-111111111111', 'approved', now(),
  'a1111111-1111-4111-8111-111111111111', now(), now() + interval '1 day');
set local role authenticated;
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000004"}';
select public.save_agent_draft(
  'a0000000-0000-4000-8000-000000000101', null, 'Cael Bulk', 'consultative',
  'Merhaba, ben bir yapay zeka asistanıyım.', array[]::text[],
  'risk_or_request', 'demo', 'grounded-demo-v1', 0, 0, 30,
  array['c7000000-0000-4000-8000-000000000003']::uuid[]
);
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select throws_ok(
  $$ select public.delete_knowledge_sources('a0000000-0000-4000-8000-000000000001',
       array['c7000000-0000-4000-8000-000000000003']::uuid[]) $$,
  '23503', 'knowledge_source_in_use', 'a source a saved agent version uses is refused'
);
select is(
  (select count(*) from public.knowledge_sources where id = 'c7000000-0000-4000-8000-000000000003'),
  1::bigint, 'the refused source stays'
);

select * from finish();
rollback;
