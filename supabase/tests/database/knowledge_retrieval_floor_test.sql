-- Retrieval similarity floor: the semantic leg only returns chunks whose cosine
-- similarity to the query embedding reaches the floor. A keyword hit is still
-- returned without it, and tenant isolation is unchanged.
begin;
\ir _support/seed_baseline.psql
select plan(5);

set local role postgres;
insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after, refreshed_at)
values
  ('a1111111-0000-4000-8000-000000000001', 'a1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('b1111111-0000-4000-8000-000000000001', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update
set not_after = excluded.not_after, refreshed_at = excluded.refreshed_at, updated_at = excluded.updated_at;

insert into public.knowledge_sources (
  id, organization_id, site_id, source_type, name, source_key, status, progress,
  created_by, publication_status, approved_at, approved_by, freshness_checked_at, fresh_until
) values
  ('c1000000-0000-4000-8000-0000000000f1', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'manual', 'Floor policy A', repeat('8',64), 'ready', 100, 'a1111111-1111-4111-8111-111111111111', 'approved', now(), 'a1111111-1111-4111-8111-111111111111', now(), now() + interval '1 day'),
  ('c1000000-0000-4000-8000-0000000000f2', 'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101', 'manual', 'Floor policy B', repeat('9',64), 'ready', 100, 'b1111111-1111-4111-8111-111111111111', 'approved', now(), 'b1111111-1111-4111-8111-111111111111', now(), now() + interval '1 day');
insert into public.knowledge_versions (id, organization_id, site_id, source_id, version_number, content_sha256, status, extracted_at, created_by)
values
  ('c2000000-0000-4000-8000-0000000000f1', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'c1000000-0000-4000-8000-0000000000f1', 1, repeat('8',64), 'ready', now(), 'a1111111-1111-4111-8111-111111111111'),
  ('c2000000-0000-4000-8000-0000000000f2', 'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101', 'c1000000-0000-4000-8000-0000000000f2', 1, repeat('9',64), 'ready', now(), 'b1111111-1111-4111-8111-111111111111');
update public.knowledge_sources as source set current_version_id = version.id
from public.knowledge_versions as version where version.source_id = source.id and source.id in ('c1000000-0000-4000-8000-0000000000f1', 'c1000000-0000-4000-8000-0000000000f2');
insert into public.documents (id, organization_id, site_id, source_id, version_id, title, mime_type, byte_size, content_sha256)
values
  ('c3000000-0000-4000-8000-0000000000f1', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'c1000000-0000-4000-8000-0000000000f1', 'c2000000-0000-4000-8000-0000000000f1', 'Floor policy A', 'text/plain', 32, repeat('8',64)),
  ('c3000000-0000-4000-8000-0000000000f2', 'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101', 'c1000000-0000-4000-8000-0000000000f2', 'c2000000-0000-4000-8000-0000000000f2', 'Floor policy B', 'text/plain', 32, repeat('9',64));
-- Chunk embedding points along axis 1.
insert into public.chunks (id, organization_id, site_id, source_id, version_id, document_id, ordinal, content, content_sha256, start_line, end_line, embedding, embedding_model, embedded_at)
values
  ('c4000000-0000-4000-8000-0000000000f1', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'c1000000-0000-4000-8000-0000000000f1', 'c2000000-0000-4000-8000-0000000000f1', 'c3000000-0000-4000-8000-0000000000f1', 0, 'Kargo ücreti elli liradır.', repeat('8',64), 1, 1, (array[1::real] || array_fill(0::real, array[383]))::extensions.vector, 'test-384', now()),
  ('c4000000-0000-4000-8000-0000000000f2', 'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101', 'c1000000-0000-4000-8000-0000000000f2', 'c2000000-0000-4000-8000-0000000000f2', 'c3000000-0000-4000-8000-0000000000f2', 0, 'Kargo ücreti yüz liradır.', repeat('9',64), 1, 1, (array[1::real] || array_fill(0::real, array[383]))::extensions.vector, 'test-384', now());

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001","email":"owner-a@example.test"}';

select is(
  (select count(*)::int from public.retrieve_approved_knowledge(
    'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101',
    'zzqx yokboyle', (array[1::real] || array_fill(0::real, array[383]))::extensions.vector)),
  1, 'allow: no keyword hit but a close embedding returns the chunk'
);
select is(
  (select count(*)::int from public.retrieve_approved_knowledge(
    'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101',
    'zzqx yokboyle', (array[0::real, 1::real] || array_fill(0::real, array[382]))::extensions.vector)),
  0, 'deny: no keyword hit and an unrelated embedding returns nothing'
);
select is(
  (select count(*)::int from public.retrieve_approved_knowledge(
    'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101',
    'kargo', (array[0::real, 1::real] || array_fill(0::real, array[382]))::extensions.vector)),
  1, 'allow: a keyword hit is returned without semantic closeness'
);
select is(
  (select count(*)::int from public.retrieve_approved_knowledge(
    'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101',
    'kargo')),
  1, 'keyword-only retrieval is unchanged'
);
select is(
  (select count(*)::int from public.retrieve_approved_knowledge(
    'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101',
    'kargo', (array[1::real] || array_fill(0::real, array[383]))::extensions.vector)),
  0, 'deny: tenant A cannot retrieve tenant B knowledge'
);

select * from finish();
rollback;
