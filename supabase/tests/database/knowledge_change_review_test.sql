-- P5.4 knowledge conflict and approved re-training: a recrawl or reindex of an
-- approved source never puts unreviewed content into production. Changed
-- content waits in a change review with an impact preview, a price change needs
-- an owner/admin with acknowledgement, a deleted page opens a removal review and
-- stays out of retrieval, a disabled source cannot be re-trained, and every
-- approved change has a rollback. Tenant isolation and grants are checked.
begin;
\ir _support/seed_baseline.psql
select plan(61);

-- Helpers (rolled back with the transaction) ----------------------------------
create function pg_temp.crawl(p_source uuid, p_lines text[])
returns uuid language plpgsql as $$
declare
  v_job public.ingestion_jobs;
  v_document uuid := gen_random_uuid();
  v_index integer := 0;
  v_line text;
begin
  select * into v_job from public.ingestion_jobs
  where source_id = p_source and status = 'pending';
  update public.ingestion_jobs set status = 'processing', attempt_count = 1 where id = v_job.id;
  insert into public.documents (id, organization_id, site_id, source_id, version_id, title,
    canonical_url, mime_type, byte_size, content_sha256)
  select v_document, organization_id, site_id, id, v_job.version_id, name, canonical_url,
    'text/html', 64, encode(sha256(convert_to(array_to_string(p_lines, '|'), 'UTF8')), 'hex')
  from public.knowledge_sources where id = p_source;
  foreach v_line in array p_lines loop
    insert into public.chunks (organization_id, site_id, source_id, version_id, document_id,
      ordinal, content, content_sha256, has_price, price_line_numbers)
    select organization_id, site_id, id, v_job.version_id, v_document, v_index, v_line,
      encode(sha256(convert_to(v_line, 'UTF8')), 'hex'),
      v_line ~ '\d\s?TL', case when v_line ~ '\d\s?TL' then array[1] else '{}'::int[] end
    from public.knowledge_sources where id = p_source;
    v_index := v_index + 1;
  end loop;
  return v_job.id;
end;
$$;

create function pg_temp.snippets(p_query text)
returns text language sql as $$
  select coalesce(string_agg(snippet, ' | ' order by snippet), '')
  from public.retrieve_approved_knowledge('a0000000-0000-4000-8000-000000000001',
    'a0000000-0000-4000-8000-000000000101', p_query);
$$;
grant execute on function pg_temp.snippets(text) to authenticated;

insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after, refreshed_at) values
  ('e5400000-0000-4000-8000-000000000901', 'a1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('e5400000-0000-4000-8000-000000000902', 'a4444444-4444-4444-8444-444444444444', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('e5400000-0000-4000-8000-000000000903', 'a2222222-2222-4222-8222-222222222222', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('e5400000-0000-4000-8000-000000000904', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('e5400000-0000-4000-8000-000000000905', 'a3333333-3333-4333-8333-333333333333', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update set not_after = excluded.not_after;

\set owner '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"e5400000-0000-4000-8000-000000000901"}'
\set editor '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"e5400000-0000-4000-8000-000000000902"}'
\set viewer '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"e5400000-0000-4000-8000-000000000903"}'
\set owner_b '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"e5400000-0000-4000-8000-000000000904"}'
\set admin '{"sub":"a3333333-3333-4333-8333-333333333333","session_id":"e5400000-0000-4000-8000-000000000905"}'

-- Structure, RLS and grants ----------------------------------------------------
select ok((select bool_and(relrowsecurity) from pg_class where oid in (
  'public.knowledge_change_reviews'::regclass, 'public.knowledge_change_review_events'::regclass)),
  'review tables have RLS');
select ok(not has_table_privilege('anon', 'public.knowledge_change_reviews', 'select,insert,update,delete')
  and not has_table_privilege('anon', 'public.knowledge_change_review_events', 'select,insert,update,delete'),
  'anon has no review privileges');
select ok(has_table_privilege('authenticated', 'public.knowledge_change_reviews', 'select')
  and not has_table_privilege('authenticated', 'public.knowledge_change_reviews', 'insert,update,delete')
  and not has_table_privilege('authenticated', 'public.knowledge_change_review_events', 'insert,update,delete'),
  'members are read-only on review tables');
select ok(not has_table_privilege('service_role', 'public.knowledge_change_reviews', 'insert,update,delete')
  and not has_table_privilege('service_role', 'public.knowledge_change_review_events', 'insert,update,delete'),
  'the worker cannot write a review decision directly');
select ok(has_function_privilege('authenticated', 'public.approve_knowledge_change(uuid,text[],text)', 'execute')
  and not has_function_privilege('service_role', 'public.approve_knowledge_change(uuid,text[],text)', 'execute')
  and not has_function_privilege('anon', 'public.approve_knowledge_change(uuid,text[],text)', 'execute'),
  'approval needs a signed-in human; no automatic approver has the grant');
select ok(not has_function_privilege('service_role', 'public.rollback_knowledge_change(uuid,text)', 'execute')
  and not has_function_privilege('anon', 'public.reject_knowledge_change(uuid,text)', 'execute')
  and not has_function_privilege('anon', 'public.set_knowledge_source_freshness(uuid,integer)', 'execute'),
  'rollback, reject and freshness changes are member-only');
select ok(not has_function_privilege('authenticated', 'private.open_knowledge_change_review(public.knowledge_sources,text,uuid,text)', 'execute')
  and not has_function_privilege('service_role', 'private.knowledge_change_impact(uuid,uuid,uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.knowledge_version_digest(uuid)', 'execute'),
  'private review helpers are not callable');

-- Fixture: an approved URL source with a price, served to the widget ----------
insert into public.knowledge_sources (id, organization_id, site_id, source_type, name, source_key,
  canonical_url, created_by) values
  ('c5400000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000101', 'url', 'Pricing page', repeat('a', 63) || '1',
   'https://a.example.test/pricing', 'a1111111-1111-4111-8111-111111111111'),
  ('c5400000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000101', 'url', 'Old campaign page', repeat('a', 63) || '2',
   'https://a.example.test/campaign', 'a1111111-1111-4111-8111-111111111111');
insert into public.knowledge_versions (id, organization_id, site_id, source_id, version_number,
  content_sha256, status, created_by) values
  ('c5410000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000101', 'c5400000-0000-4000-8000-000000000001', 1,
   repeat('b', 64), 'processing', 'a1111111-1111-4111-8111-111111111111'),
  ('c5410000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000101', 'c5400000-0000-4000-8000-000000000002', 1,
   repeat('c', 64), 'processing', 'a1111111-1111-4111-8111-111111111111');
insert into public.ingestion_jobs (organization_id, site_id, source_id, version_id, status, idempotency_key)
select organization_id, site_id, source_id, id, 'pending', encode(sha256(convert_to(id::text, 'UTF8')), 'hex')
from public.knowledge_versions where id in ('c5410000-0000-4000-8000-000000000001', 'c5410000-0000-4000-8000-000000000002');

select pg_temp.crawl('c5400000-0000-4000-8000-000000000001',
  array['Başlangıç paketi aylık 1.500 TL.', 'Kurulum 3 gün sürer.']) as job1 \gset
select pg_temp.crawl('c5400000-0000-4000-8000-000000000002',
  array['Kampanya paketi 990 TL.']) as job2 \gset
update public.ingestion_jobs set queue_message_id = 1 where id in (:'job1', :'job2');
set local role service_role;
select public.complete_ingestion_job(:'job1', 1);
select public.complete_ingestion_job(:'job2', 1);
reset role;

select is((select count(*)::int from public.knowledge_change_reviews
  where source_id in ('c5400000-0000-4000-8000-000000000001', 'c5400000-0000-4000-8000-000000000002')), 0,
  'the first ingestion of a draft source opens no review');

set local role authenticated;
set local request.jwt.claims = :'owner';
select public.set_knowledge_source_lifecycle('c5400000-0000-4000-8000-000000000001', 'approved');
select public.set_knowledge_source_lifecycle('c5400000-0000-4000-8000-000000000002', 'approved');
select is((select approved_version_id from public.knowledge_sources where id = 'c5400000-0000-4000-8000-000000000001'),
  'c5410000-0000-4000-8000-000000000001'::uuid, 'approving a source pins the version a human saw');
select matches(pg_temp.snippets('Başlangıç paketi'), '1\.500 TL', 'the approved price is served');

-- Price change on recrawl: candidate only, production unchanged ---------------
select ok(public.request_knowledge_reindex('c5400000-0000-4000-8000-000000000001') is not null,
  'owner requests a reindex');
reset role;
select pg_temp.crawl('c5400000-0000-4000-8000-000000000001',
  array['Başlangıç paketi aylık 1.750 TL.', 'Kurulum 3 gün sürer.']) as job3 \gset
select queue_message_id as msg3 from public.ingestion_jobs where id = :'job3' \gset
set local role service_role;
select public.complete_ingestion_job(:'job3', :'msg3');
reset role;
select id as review_price, candidate_version_id as cand_price
from public.knowledge_change_reviews
where source_id = 'c5400000-0000-4000-8000-000000000001' and status = 'pending' \gset

select ok(:'review_price' is not null
  and (select kind = 'content_changed' from public.knowledge_change_reviews where id = :'review_price'),
  'changed content of an approved source opens a pending change review');
select is((select risk_flags from public.knowledge_change_reviews where id = :'review_price'),
  array['content_changed', 'price_changed'], 'a changed price is flagged as a high-risk price change');
select results_eq(
  format($q$select (impact->>'price_chunks_added')::int, (impact->>'price_chunks_removed')::int,
    (impact->>'chunks_unchanged')::int, (impact->>'pages_removed')::int
    from public.knowledge_change_reviews where id = %L$q$, :'review_price'),
  $$values (1, 1, 1, 0)$$, 'the impact preview counts what enters and leaves production');
select results_eq(
  $$select current_version_id = approved_version_id, status from public.knowledge_sources
    where id = 'c5400000-0000-4000-8000-000000000001'$$,
  $$values (true, 'ready'::text)$$, 'production keeps serving the approved version');

set local role authenticated;
set local request.jwt.claims = :'owner';
select matches(pg_temp.snippets('Başlangıç paketi'), '1\.500 TL', 'the unapproved price is not retrieved');
select doesnt_match(pg_temp.snippets('Başlangıç paketi'), '1\.750', 'the candidate never reaches retrieval');
select throws_ok(format('select public.approve_knowledge_change(%L, array[]::text[], %L)', :'review_price', 'Checked the page'),
  '22023', 'knowledge_risk_unacknowledged', 'a price change must be acknowledged');
select throws_ok(format('select public.approve_knowledge_change(%L, array[''price_changed''], null)', :'review_price'),
  '22023', 'knowledge_note_required', 'a decision needs a note');
select throws_ok(format('select public.set_knowledge_source_lifecycle(%L, ''approved'')', 'c5400000-0000-4000-8000-000000000001'),
  '55000', 'knowledge_review_pending', 'a whole-source re-approval cannot bypass a pending review');

set local request.jwt.claims = :'editor';
select throws_ok(format('select public.approve_knowledge_change(%L, array[''price_changed''], %L)', :'review_price', 'Checked the page'),
  '42501', 'knowledge_high_risk_requires_admin', 'an editor cannot approve a price change');
set local request.jwt.claims = :'viewer';
select throws_ok(format('select public.approve_knowledge_change(%L, array[''price_changed''], %L)', :'review_price', 'Checked the page'),
  '42501', 'knowledge_permission_denied', 'a viewer cannot approve');
select is((select count(*)::int from public.knowledge_change_reviews where id = :'review_price'), 1,
  'a viewer can read the review');
set local request.jwt.claims = :'owner_b';
select is((select count(*)::int from public.knowledge_change_reviews where id = :'review_price'), 0,
  'tenant B cannot read tenant A reviews');
select is((select count(*)::int from public.knowledge_change_review_events where review_id = :'review_price'), 0,
  'tenant B cannot read tenant A review events');
select throws_ok(format('select public.approve_knowledge_change(%L, array[''price_changed''], %L)', :'review_price', 'Checked the page'),
  '42501', 'knowledge_permission_denied', 'tenant B cannot approve tenant A changes');
select is(pg_temp.snippets('Başlangıç paketi'), '', 'tenant B retrieves nothing from tenant A');

set local request.jwt.claims = :'owner';
select is(public.approve_knowledge_change(:'review_price', array['price_changed'], 'Price confirmed with sales'),
  :'review_price'::uuid, 'owner approves the acknowledged price change');
select matches(pg_temp.snippets('Başlangıç paketi'), '1\.750 TL', 'the approved price now reaches retrieval');
select is((select approved_version_id from public.knowledge_sources where id = 'c5400000-0000-4000-8000-000000000001'),
  :'cand_price'::uuid, 'the candidate became the approved version');
select is(array(select action from public.knowledge_change_review_events where review_id = :'review_price' order by action),
  array['approved', 'created'], 'the decision ledger records creation and approval');
reset role;
select throws_ok(format('update public.knowledge_change_reviews set impact = ''{}''::jsonb where id = %L', :'review_price'),
  '55000', 'knowledge_review_immutable', 'review content is immutable');
select throws_ok(format('update public.knowledge_change_review_events set note = ''x'' where review_id = %L', :'review_price'),
  '55000', 'knowledge_review_events_append_only', 'the decision ledger is append-only');

-- Rollback ---------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = :'admin';
select is(public.rollback_knowledge_change(:'review_price', 'Sales withdrew the new price'),
  :'review_price'::uuid, 'admin rolls the approved change back');
select matches(pg_temp.snippets('Başlangıç paketi'), '1\.500 TL', 'rollback restores the previously approved price');
select throws_ok(format('select public.rollback_knowledge_change(%L, %L)', :'review_price', 'Again please'),
  '55000', 'knowledge_rollback_unavailable', 'a change is rolled back only once');

-- Unchanged recrawl renews freshness, opens nothing ----------------------------
set local request.jwt.claims = :'owner';
select public.request_knowledge_reindex('c5400000-0000-4000-8000-000000000001');
reset role;
select pg_temp.crawl('c5400000-0000-4000-8000-000000000001',
  array['Başlangıç paketi aylık 1.500 TL.', 'Kurulum 3 gün sürer.']) as job4 \gset
select queue_message_id as msg4, version_id as ver4 from public.ingestion_jobs where id = :'job4' \gset
set local role service_role;
select public.complete_ingestion_job(:'job4', :'msg4');
reset role;
select is((select count(*)::int from public.knowledge_change_reviews
  where source_id = 'c5400000-0000-4000-8000-000000000001' and status = 'pending'), 0,
  'identical content opens no review');
select results_eq(
  format($q$select approved_version_id = %L::uuid, fresh_until > now() + interval '29 days'
    from public.knowledge_sources where id = 'c5400000-0000-4000-8000-000000000001'$q$, :'ver4'),
  $$values (true, true)$$, 'identical content only renews the freshness window');

-- Deleted page: removal review, out of production at once ----------------------
set local role authenticated;
set local request.jwt.claims = :'owner';
select public.request_knowledge_reindex('c5400000-0000-4000-8000-000000000002');
reset role;
update public.ingestion_jobs set status = 'processing', attempt_count = 1
where source_id = 'c5400000-0000-4000-8000-000000000002' and status = 'pending'
returning id as job5, queue_message_id as msg5 \gset
set local role service_role;
select is(public.fail_ingestion_job(:'job5', :'msg5', 'CRAWL_PAGE_GONE', false), 'failed',
  'a 404/410 page fails the crawl without retry');
reset role;
select id as review_gone from public.knowledge_change_reviews
where source_id = 'c5400000-0000-4000-8000-000000000002' and status = 'pending' \gset
select results_eq(
  format($q$select kind, risk_flags, (impact->>'chunks_removed')::int from public.knowledge_change_reviews where id = %L$q$, :'review_gone'),
  $$values ('source_removed'::text, array['price_changed', 'page_removed']::text[], 1)$$,
  'a deleted page opens a removal review with its impact');
set local role authenticated;
set local request.jwt.claims = :'owner';
select doesnt_match(pg_temp.snippets('Kampanya paketi'), '990', 'a deleted page leaves retrieval immediately');
select is(public.reject_knowledge_change(:'review_gone', 'Page moved temporarily'),
  :'review_gone'::uuid, 'rejecting a removal keeps the approved version');
select matches(pg_temp.snippets('Kampanya paketi'), '990 TL', 'the kept page is served again while fresh');

set local request.jwt.claims = :'owner';
select public.request_knowledge_reindex('c5400000-0000-4000-8000-000000000002');
reset role;
update public.ingestion_jobs set status = 'processing', attempt_count = 1
where source_id = 'c5400000-0000-4000-8000-000000000002' and status = 'pending'
returning id as job6, queue_message_id as msg6 \gset
set local role service_role;
select public.fail_ingestion_job(:'job6', :'msg6', 'CRAWL_PAGE_GONE', false);
reset role;
select id as review_gone2 from public.knowledge_change_reviews
where source_id = 'c5400000-0000-4000-8000-000000000002' and status = 'pending' \gset
set local role authenticated;
set local request.jwt.claims = :'owner';
select is(public.approve_knowledge_change(:'review_gone2', array['price_changed', 'page_removed'], 'Campaign ended'),
  :'review_gone2'::uuid, 'owner approves the removal');
select is((select publication_status from public.knowledge_sources where id = 'c5400000-0000-4000-8000-000000000002'),
  'disabled', 'an approved removal disables the source');

-- Disabled source: never re-trained, never approved -----------------------------
select public.request_knowledge_reindex('c5400000-0000-4000-8000-000000000002');
reset role;
select pg_temp.crawl('c5400000-0000-4000-8000-000000000002', array['Kampanya paketi 790 TL.']) as job7 \gset
select queue_message_id as msg7 from public.ingestion_jobs where id = :'job7' \gset
set local role service_role;
select public.complete_ingestion_job(:'job7', :'msg7');
update public.knowledge_sources set next_recrawl_at = now() - interval '1 hour'
where id = 'c5400000-0000-4000-8000-000000000002';
select is((select count(*)::int from public.knowledge_change_reviews
  where source_id = 'c5400000-0000-4000-8000-000000000002' and status = 'pending'), 0,
  'new content of a disabled source opens no review');
select public.enqueue_due_knowledge_recrawls(25);
select is((select count(*)::int from public.ingestion_jobs
  where source_id = 'c5400000-0000-4000-8000-000000000002' and status = 'pending'), 0,
  'the scheduler never recrawls a disabled source');
reset role;
set local role authenticated;
set local request.jwt.claims = :'owner';
select doesnt_match(pg_temp.snippets('Kampanya paketi'), '790|990', 'a disabled source is never retrieved');

-- Text change, then the source is disabled before review ------------------------
select public.request_knowledge_reindex('c5400000-0000-4000-8000-000000000001');
reset role;
select pg_temp.crawl('c5400000-0000-4000-8000-000000000001',
  array['Başlangıç paketi aylık 1.500 TL.', 'Kurulum 2 gün sürer.']) as job8 \gset
select queue_message_id as msg8 from public.ingestion_jobs where id = :'job8' \gset
set local role service_role;
select public.complete_ingestion_job(:'job8', :'msg8');
reset role;
select id as review_text from public.knowledge_change_reviews
where source_id = 'c5400000-0000-4000-8000-000000000001' and status = 'pending' \gset
select is((select risk_flags from public.knowledge_change_reviews where id = :'review_text'),
  array['content_changed'], 'a text-only change is low risk');
set local role authenticated;
set local request.jwt.claims = :'owner';
select public.set_knowledge_source_lifecycle('c5400000-0000-4000-8000-000000000001', 'disabled');
set local request.jwt.claims = :'editor';
select throws_ok(format('select public.approve_knowledge_change(%L, array[]::text[], %L)', :'review_text', 'Looks right'),
  '55000', 'knowledge_source_disabled', 'a change of a disabled source cannot be approved');
select is(public.reject_knowledge_change(:'review_text', 'Re-check after re-enabling'),
  :'review_text'::uuid, 'an editor rejects the stale review');
set local request.jwt.claims = :'owner';
select is((select publication_status from public.set_knowledge_source_lifecycle('c5400000-0000-4000-8000-000000000001', 'approved')),
  'approved', 'the source is re-approved with its last approved version');
select public.request_knowledge_reindex('c5400000-0000-4000-8000-000000000001');
reset role;
select pg_temp.crawl('c5400000-0000-4000-8000-000000000001',
  array['Başlangıç paketi aylık 1.500 TL.', 'Kurulum 2 gün sürer.']) as job11 \gset
select queue_message_id as msg11 from public.ingestion_jobs where id = :'job11' \gset
set local role service_role;
select public.complete_ingestion_job(:'job11', :'msg11');
reset role;
select id as review_text2 from public.knowledge_change_reviews
where source_id = 'c5400000-0000-4000-8000-000000000001' and status = 'pending' \gset
set local role authenticated;
set local request.jwt.claims = :'editor';
select is(public.approve_knowledge_change(:'review_text2', array[]::text[], 'Install time updated'),
  :'review_text2'::uuid, 'an editor approves a low-risk text change');
select matches(pg_temp.snippets('Kurulum'), '2 gün', 'the approved text change is served');

-- Superseded candidate -----------------------------------------------------------
set local request.jwt.claims = :'owner';
select public.request_knowledge_reindex('c5400000-0000-4000-8000-000000000001');
reset role;
select pg_temp.crawl('c5400000-0000-4000-8000-000000000001',
  array['Başlangıç paketi aylık 1.500 TL.', 'Kurulum 4 gün sürer.']) as job9 \gset
select queue_message_id as msg9 from public.ingestion_jobs where id = :'job9' \gset
set local role service_role;
select public.complete_ingestion_job(:'job9', :'msg9');
reset role;
select id as review_old from public.knowledge_change_reviews
where source_id = 'c5400000-0000-4000-8000-000000000001' and status = 'pending' \gset
set local role authenticated;
set local request.jwt.claims = :'owner';
select public.request_knowledge_reindex('c5400000-0000-4000-8000-000000000001');
reset role;
select pg_temp.crawl('c5400000-0000-4000-8000-000000000001',
  array['Başlangıç paketi aylık 1.500 TL.', 'Kurulum 5 gün sürer.']) as job10 \gset
select queue_message_id as msg10 from public.ingestion_jobs where id = :'job10' \gset
set local role service_role;
select public.complete_ingestion_job(:'job10', :'msg10');
reset role;
select is((select status from public.knowledge_change_reviews where id = :'review_old'), 'superseded',
  'a newer candidate supersedes the older pending review');
select is((select count(*)::int from public.knowledge_change_reviews
  where source_id = 'c5400000-0000-4000-8000-000000000001' and status = 'pending'), 1,
  'only one review is pending per source');

-- Freshness schedule ---------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = :'editor';
select ok(public.set_knowledge_source_freshness('c5400000-0000-4000-8000-000000000001', 24) < now() + interval '25 hours',
  'an editor shortens the recrawl period');
select ok((select fresh_until <= freshness_checked_at + interval '24 hours' and freshness_ttl = interval '24 hours'
  from public.knowledge_sources where id = 'c5400000-0000-4000-8000-000000000001'),
  'a shorter period also shortens the current freshness window');
select throws_ok($$select public.set_knowledge_source_freshness('c5400000-0000-4000-8000-000000000001', 0)$$,
  '22023', 'knowledge_freshness_invalid', 'an invalid period is rejected');
set local request.jwt.claims = :'viewer';
select throws_ok($$select public.set_knowledge_source_freshness('c5400000-0000-4000-8000-000000000001', 48)$$,
  '42501', 'knowledge_permission_denied', 'a viewer cannot change the schedule');
set local request.jwt.claims = :'owner_b';
select throws_ok($$select public.set_knowledge_source_freshness('c5400000-0000-4000-8000-000000000001', 48)$$,
  '42501', 'knowledge_permission_denied', 'tenant B cannot change tenant A schedules');

select * from finish();
rollback;
