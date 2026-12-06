-- P5.4 Knowledge conflict and approved re-training.
-- Earlier migrations stay immutable; this one only appends.
--
-- Before P5.4 a recrawl or reindex of an approved source activated the new
-- content as soon as ingestion finished, so unreviewed text reached the widget.
-- From now on an approved source keeps serving the version a human approved
-- (approved_version_id). New content that differs becomes a candidate with a
-- change review and an impact preview; only a signed-in human approves it.
-- Identical content only renews freshness. A deleted page opens a removal
-- review and stays out of production (fail-closed). Every decision is in an
-- append-only ledger and an approved change can be rolled back.
-- Retrieval is unchanged: it serves current_version_id of approved, ready,
-- fresh sources, and current_version_id of an approved source is now always a
-- human-approved version.

alter table public.knowledge_sources
  add column approved_version_id uuid,
  add constraint knowledge_sources_approved_version_fkey
    foreign key (organization_id, approved_version_id)
    references public.knowledge_versions (organization_id, id)
    on delete set null (approved_version_id);

create index knowledge_sources_approved_version_idx
  on public.knowledge_sources (organization_id, approved_version_id)
  where approved_version_id is not null;

-- Existing approved sources were approved with their current version.
update public.knowledge_sources
set approved_version_id = current_version_id
where publication_status = 'approved' and current_version_id is not null;

create table public.knowledge_change_reviews (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  site_id uuid not null,
  source_id uuid not null,
  kind text not null check (kind in ('content_changed', 'source_removed')),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'rolled_back', 'superseded')),
  base_version_id uuid,
  candidate_version_id uuid,
  impact jsonb not null check (jsonb_typeof(impact) = 'object'),
  risk_flags text[] not null default '{}'
    check (risk_flags <@ array['content_changed', 'price_changed', 'page_removed', 'pii_detected']::text[]),
  error_code text check (error_code is null or error_code ~ '^[A-Z0-9_]{3,64}$'),
  created_at timestamptz not null default now(),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) between 3 and 500),
  acknowledged_risks text[] not null default '{}',
  rolled_back_by uuid references public.profiles (id) on delete set null,
  rolled_back_at timestamptz,
  foreign key (organization_id, site_id)
    references public.sites (organization_id, id) on delete cascade,
  foreign key (organization_id, source_id)
    references public.knowledge_sources (organization_id, id) on delete cascade,
  foreign key (organization_id, base_version_id)
    references public.knowledge_versions (organization_id, id) on delete cascade,
  foreign key (organization_id, candidate_version_id)
    references public.knowledge_versions (organization_id, id) on delete cascade,
  unique (organization_id, id),
  check ((kind = 'content_changed') = (candidate_version_id is not null)),
  check (kind <> 'source_removed' or base_version_id is not null),
  check (status not in ('approved', 'rejected') or (decided_at is not null)),
  check (status <> 'rolled_back' or rolled_back_at is not null)
);

create unique index knowledge_change_reviews_one_pending_idx
  on public.knowledge_change_reviews (source_id)
  where status = 'pending';
create index knowledge_change_reviews_site_idx
  on public.knowledge_change_reviews (organization_id, site_id, created_at desc);
create index knowledge_change_reviews_source_idx
  on public.knowledge_change_reviews (organization_id, source_id, created_at desc);
create index knowledge_change_reviews_base_idx
  on public.knowledge_change_reviews (organization_id, base_version_id);
create index knowledge_change_reviews_candidate_idx
  on public.knowledge_change_reviews (organization_id, candidate_version_id);
create index knowledge_change_reviews_decided_by_idx
  on public.knowledge_change_reviews (decided_by);
create index knowledge_change_reviews_rolled_back_by_idx
  on public.knowledge_change_reviews (rolled_back_by);

create table public.knowledge_change_review_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  review_id uuid not null,
  action text not null
    check (action in ('created', 'approved', 'rejected', 'rolled_back', 'superseded')),
  actor_user_id uuid references public.profiles (id) on delete set null,
  note text check (note is null or char_length(note) <= 500),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now(),
  foreign key (organization_id, review_id)
    references public.knowledge_change_reviews (organization_id, id) on delete cascade
);

create index knowledge_change_review_events_timeline_idx
  on public.knowledge_change_review_events (organization_id, review_id, created_at);
create index knowledge_change_review_events_actor_idx
  on public.knowledge_change_review_events (actor_user_id);

alter table public.knowledge_change_reviews enable row level security;
alter table public.knowledge_change_review_events enable row level security;

revoke all on table public.knowledge_change_reviews, public.knowledge_change_review_events
  from public, anon, authenticated, service_role;
grant select on table public.knowledge_change_reviews, public.knowledge_change_review_events
  to authenticated, service_role;

create policy knowledge_change_reviews_select_member
on public.knowledge_change_reviews for select to authenticated
using ((select private.is_organization_member(organization_id)));

create policy knowledge_change_review_events_select_member
on public.knowledge_change_review_events for select to authenticated
using ((select private.is_organization_member(organization_id)));

-- Review content never changes; only the decision moves along a fixed path. --
create function private.guard_knowledge_change_review()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (old.organization_id, old.site_id, old.source_id, old.kind,
      old.base_version_id, old.candidate_version_id, old.impact,
      old.risk_flags, old.error_code, old.created_at)
    is distinct from
     (new.organization_id, new.site_id, new.source_id, new.kind,
      new.base_version_id, new.candidate_version_id, new.impact,
      new.risk_flags, new.error_code, new.created_at)
  then
    raise exception 'knowledge_review_immutable' using errcode = '55000';
  end if;
  if new.status is distinct from old.status and not (
    (old.status = 'pending' and new.status in ('approved', 'rejected', 'superseded'))
    or (old.status = 'approved' and new.status = 'rolled_back'))
  then
    raise exception 'knowledge_review_transition_invalid' using errcode = '55000';
  end if;
  return new;
end;
$$;

create trigger knowledge_change_reviews_guard
before update on public.knowledge_change_reviews
for each row execute function private.guard_knowledge_change_review();

create function private.guard_knowledge_change_review_event()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'knowledge_review_events_append_only' using errcode = '55000';
end;
$$;

create trigger knowledge_change_review_events_append_only
before update on public.knowledge_change_review_events
for each row execute function private.guard_knowledge_change_review_event();

-- Content fingerprint of a version: its ordered chunk hashes. ----------------
create function private.knowledge_version_digest(p_version_id uuid)
returns text
language sql
stable
set search_path = '', extensions
as $$
  select encode(extensions.digest(coalesce(string_agg(chunk.content_sha256, ',' order by
    document.canonical_url nulls first, document.page_reference nulls first,
    chunk.ordinal, chunk.content_sha256), ''), 'sha256'), 'hex')
  from public.chunks as chunk
  inner join public.documents as document on document.id = chunk.document_id
  where chunk.version_id = p_version_id;
$$;

-- Impact preview: what would leave and enter production knowledge, and how
-- many recent widget answers cited this source. Counts only, never content.
create function private.knowledge_change_impact(
  p_source_id uuid,
  p_base_version_id uuid,
  p_candidate_version_id uuid
)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with base as (
    select chunk.content_sha256, chunk.has_price, cardinality(chunk.pii_types) > 0 as has_pii
    from public.chunks as chunk
    where p_base_version_id is not null and chunk.version_id = p_base_version_id
  ),
  candidate as (
    select chunk.content_sha256, chunk.has_price, cardinality(chunk.pii_types) > 0 as has_pii
    from public.chunks as chunk
    where p_candidate_version_id is not null and chunk.version_id = p_candidate_version_id
  ),
  base_documents as (
    select distinct coalesce(document.canonical_url, document.title) as page
    from public.documents as document
    where p_base_version_id is not null and document.version_id = p_base_version_id
  ),
  candidate_documents as (
    select distinct coalesce(document.canonical_url, document.title) as page
    from public.documents as document
    where p_candidate_version_id is not null and document.version_id = p_candidate_version_id
  ),
  source as (
    select organization_id from public.knowledge_sources where id = p_source_id
  )
  select jsonb_build_object(
    'chunks_added', (select count(*) from candidate where content_sha256 not in (select content_sha256 from base)),
    'chunks_removed', (select count(*) from base where content_sha256 not in (select content_sha256 from candidate)),
    'chunks_unchanged', (select count(*) from candidate where content_sha256 in (select content_sha256 from base)),
    'price_chunks_added', (select count(*) from candidate where has_price and content_sha256 not in (select content_sha256 from base)),
    'price_chunks_removed', (select count(*) from base where has_price and content_sha256 not in (select content_sha256 from candidate)),
    'pii_chunks_added', (select count(*) from candidate where has_pii and content_sha256 not in (select content_sha256 from base)),
    'pages_removed', (select count(*) from base_documents where page not in (select page from candidate_documents)),
    'pages_added', (select count(*) from candidate_documents where page not in (select page from base_documents)),
    'recent_answers_citing', (
      select count(*)
      from public.messages as message
      where message.organization_id = (select organization_id from source)
        and message.role = 'assistant'
        and message.created_at > now() - interval '30 days'
        and message.citations @> jsonb_build_array(jsonb_build_object('sourceId', p_source_id::text))
    )
  );
$$;

create function private.knowledge_risk_flags(p_kind text, p_impact jsonb)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array_remove(array[
    case when p_kind = 'content_changed' then 'content_changed' end,
    case when (p_impact ->> 'price_chunks_added')::int > 0
      or (p_impact ->> 'price_chunks_removed')::int > 0 then 'price_changed' end,
    case when p_kind = 'source_removed'
      or (p_impact ->> 'pages_removed')::int > 0 then 'page_removed' end,
    case when (p_impact ->> 'pii_chunks_added')::int > 0 then 'pii_detected' end
  ]::text[], null);
$$;

-- Opens a review and supersedes an older pending one for the same source.
create function private.open_knowledge_change_review(
  p_source public.knowledge_sources,
  p_kind text,
  p_candidate_version_id uuid,
  p_error_code text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old record;
  v_impact jsonb;
  v_review_id uuid;
begin
  for v_old in
    update public.knowledge_change_reviews as review
    set status = 'superseded'
    where review.source_id = p_source.id and review.status = 'pending'
    returning review.id, review.organization_id
  loop
    insert into public.knowledge_change_review_events (organization_id, review_id, action, details)
    values (v_old.organization_id, v_old.id, 'superseded', '{}'::jsonb);
  end loop;

  v_impact := private.knowledge_change_impact(
    p_source.id, p_source.approved_version_id, p_candidate_version_id);

  insert into public.knowledge_change_reviews (
    organization_id, site_id, source_id, kind, base_version_id,
    candidate_version_id, impact, risk_flags, error_code
  ) values (
    p_source.organization_id, p_source.site_id, p_source.id, p_kind,
    p_source.approved_version_id, p_candidate_version_id, v_impact,
    private.knowledge_risk_flags(p_kind, v_impact), p_error_code
  ) returning id into v_review_id;

  insert into public.knowledge_change_review_events (organization_id, review_id, action, details)
  values (p_source.organization_id, v_review_id, 'created',
    jsonb_build_object('kind', p_kind));
  return v_review_id;
end;
$$;

-- Ingestion completion now separates "fetched" from "approved". -------------
create or replace function public.complete_ingestion_job(
  p_job_id uuid,
  p_message_id bigint
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.ingestion_jobs;
  v_source public.knowledge_sources;
begin
  select job.* into v_job
  from public.ingestion_jobs as job
  where job.id = p_job_id
  for update;
  if not found then raise exception 'job not found' using errcode = 'P0002'; end if;
  if v_job.status = 'ready' then
    perform pgmq.archive('knowledge_ingestion', p_message_id);
    return;
  end if;
  if v_job.status <> 'processing' or v_job.queue_message_id <> p_message_id then
    raise exception 'job claim mismatch' using errcode = '55000';
  end if;

  update public.ingestion_jobs as job
  set status = 'ready', progress = 100, last_error_code = null,
      finished_at = now(), updated_at = now()
  where job.id = v_job.id;
  update public.knowledge_versions as version
  set status = 'ready', extracted_at = now(), input_text = null
  where version.id = v_job.version_id;

  select source.* into v_source
  from public.knowledge_sources as source
  where source.id = v_job.source_id
  for update;

  if v_source.publication_status = 'approved'
    and v_source.approved_version_id is distinct from v_job.version_id
    and (v_source.approved_version_id is null
      or private.knowledge_version_digest(v_source.approved_version_id)
        <> private.knowledge_version_digest(v_job.version_id)) then
    -- Changed content of a live source: production keeps the approved
    -- version; the new one waits for a human decision.
    perform private.open_knowledge_change_review(v_source, 'content_changed', v_job.version_id, null);
    update public.knowledge_sources as source
    set current_version_id = source.approved_version_id,
        status = case when source.approved_version_id is null then 'failed' else 'ready' end,
        progress = 100,
        latest_error_code = case when source.approved_version_id is null
          then 'KNOWLEDGE_REVIEW_REQUIRED' else null end,
        last_crawled_at = case
          when source.source_type in ('site', 'url') then now()
          else source.last_crawled_at
        end,
        next_recrawl_at = case
          when source.source_type in ('site', 'url') then now() + source.freshness_ttl
          else null
        end,
        updated_at = now()
    where source.id = v_source.id;
  else
    -- First ingestion, a draft/disabled source, or identical approved content
    -- (only freshness is renewed, nothing new enters production).
    update public.knowledge_sources as source
    set current_version_id = v_job.version_id,
        approved_version_id = case when source.publication_status = 'approved'
          then v_job.version_id else source.approved_version_id end,
        status = 'ready',
        progress = 100,
        latest_error_code = null,
        freshness_checked_at = now(),
        fresh_until = now() + source.freshness_ttl,
        last_crawled_at = case
          when source.source_type in ('site', 'url') then now()
          else source.last_crawled_at
        end,
        next_recrawl_at = case
          when source.source_type in ('site', 'url') then now() + source.freshness_ttl
          else null
        end,
        updated_at = now()
    where source.id = v_source.id;
  end if;
  perform pgmq.archive('knowledge_ingestion', p_message_id);
end;
$$;

-- A deleted page (or a site with no content left) opens a removal review.
-- The source is already failed, so its content is out of production.
create or replace function public.fail_ingestion_job(
  p_job_id uuid,
  p_message_id bigint,
  p_error_code text,
  p_retryable boolean,
  p_retry_delay_seconds integer default 30
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.ingestion_jobs;
  v_source public.knowledge_sources;
  v_new_message_id bigint;
begin
  if p_error_code !~ '^[A-Z0-9_]{3,64}$'
    or p_retry_delay_seconds not between 0 and 86400 then
    raise exception 'invalid failure data' using errcode = '22023';
  end if;
  select * into v_job from public.ingestion_jobs where id = p_job_id for update;
  if not found then raise exception 'job not found' using errcode = 'P0002'; end if;
  if v_job.status <> 'processing' or v_job.queue_message_id <> p_message_id then
    raise exception 'job claim mismatch' using errcode = '55000';
  end if;

  perform pgmq.archive('knowledge_ingestion', p_message_id);

  if p_retryable and v_job.attempt_count < v_job.max_attempts then
    select pgmq.send(
      'knowledge_ingestion',
      jsonb_build_object(
        'job_id', v_job.id,
        'source_id', v_job.source_id,
        'version_id', v_job.version_id
      ),
      p_retry_delay_seconds
    ) into v_new_message_id;
    update public.ingestion_jobs
    set status = 'pending', queue_message_id = v_new_message_id,
        last_error_code = p_error_code,
        next_attempt_at = now() + make_interval(secs => p_retry_delay_seconds),
        updated_at = now()
    where id = v_job.id;
    update public.knowledge_sources
    set status = 'pending', latest_error_code = p_error_code, updated_at = now()
    where id = v_job.source_id;
    return 'pending';
  end if;

  update public.ingestion_jobs
  set status = 'failed', last_error_code = p_error_code,
      finished_at = now(), updated_at = now()
  where id = v_job.id;
  update public.knowledge_versions set status = 'failed' where id = v_job.version_id;
  update public.knowledge_sources
  set status = 'failed', latest_error_code = p_error_code, updated_at = now()
  where id = v_job.source_id
  returning * into v_source;

  if p_error_code in ('CRAWL_PAGE_GONE', 'CRAWL_NO_CONTENT')
    and v_source.publication_status = 'approved'
    and v_source.approved_version_id is not null then
    perform private.open_knowledge_change_review(v_source, 'source_removed', null, p_error_code);
  end if;
  return 'failed';
end;
$$;

-- Approving a source as a whole pins the version a human looked at.
create or replace function public.set_knowledge_source_lifecycle(
  p_source_id uuid,
  p_publication_status text
)
returns table (
  source_id uuid,
  publication_status text,
  fresh_until timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source public.knowledge_sources;
begin
  if p_publication_status not in ('draft', 'approved', 'disabled') then
    raise exception 'invalid publication status' using errcode = '22023';
  end if;

  select source.* into v_source
  from public.knowledge_sources as source
  where source.id = p_source_id
  for update;

  if not found then
    raise exception 'source not found' using errcode = 'P0002';
  end if;
  if not (select private.has_organization_role(
    v_source.organization_id,
    array['owner', 'admin', 'editor']
  )) then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  if p_publication_status = 'approved' and (
    v_source.status <> 'ready'
    or v_source.current_version_id is null
    or v_source.fresh_until is null
    or v_source.fresh_until <= now()
  ) then
    raise exception 'source is not ready and fresh' using errcode = '55000';
  end if;
  if p_publication_status = 'approved' and exists (
    select 1 from public.knowledge_change_reviews as review
    where review.source_id = v_source.id and review.status = 'pending'
  ) then
    raise exception 'knowledge_review_pending' using errcode = '55000';
  end if;

  update public.knowledge_sources as source
  set publication_status = p_publication_status,
      approved_at = case when p_publication_status = 'approved' then now() else source.approved_at end,
      approved_by = case when p_publication_status = 'approved' then (select auth.uid()) else source.approved_by end,
      approved_version_id = case when p_publication_status = 'approved'
        then source.current_version_id else source.approved_version_id end,
      disabled_at = case when p_publication_status = 'disabled' then now() else null end,
      disabled_by = case when p_publication_status = 'disabled' then (select auth.uid()) else null end,
      updated_at = now()
  where source.id = p_source_id
  returning source.* into v_source;

  return query select v_source.id, v_source.publication_status, v_source.fresh_until;
end;
$$;

-- Human decisions -----------------------------------------------------------
create function private.lock_knowledge_review(p_review_id uuid)
returns public.knowledge_change_reviews
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.knowledge_change_reviews;
begin
  select review.* into v_review
  from public.knowledge_change_reviews as review
  where review.id = p_review_id
  for update;
  if not found or not (select private.has_organization_role(
    v_review.organization_id, array['owner', 'admin', 'editor'])) then
    raise exception 'knowledge_permission_denied' using errcode = '42501';
  end if;
  return v_review;
end;
$$;

create function private.require_knowledge_note(p_note text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_note is null or char_length(btrim(p_note)) not between 3 and 500 then
    raise exception 'knowledge_note_required' using errcode = '22023';
  end if;
  return btrim(p_note);
end;
$$;

create function public.approve_knowledge_change(
  p_review_id uuid,
  p_acknowledged_risks text[],
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.knowledge_change_reviews;
  v_source public.knowledge_sources;
  v_candidate public.knowledge_versions;
  v_note text;
  v_acknowledged text[] := coalesce(p_acknowledged_risks, '{}');
begin
  v_review := private.lock_knowledge_review(p_review_id);
  v_note := private.require_knowledge_note(p_note);
  if v_review.status <> 'pending' then
    raise exception 'knowledge_review_transition_invalid' using errcode = '55000';
  end if;
  if not (array_remove(v_review.risk_flags, 'content_changed') <@ v_acknowledged) then
    raise exception 'knowledge_risk_unacknowledged' using errcode = '22023';
  end if;
  if v_review.risk_flags && array['price_changed', 'page_removed', 'pii_detected']
    and not (select private.has_organization_role(v_review.organization_id, array['owner', 'admin'])) then
    raise exception 'knowledge_high_risk_requires_admin' using errcode = '42501';
  end if;

  select source.* into v_source
  from public.knowledge_sources as source
  where source.id = v_review.source_id
  for update;
  if v_source.publication_status <> 'approved' then
    raise exception 'knowledge_source_disabled' using errcode = '55000';
  end if;
  if v_source.approved_version_id is distinct from v_review.base_version_id then
    raise exception 'knowledge_review_stale' using errcode = '55000';
  end if;

  if v_review.kind = 'content_changed' then
    select version.* into v_candidate
    from public.knowledge_versions as version
    where version.id = v_review.candidate_version_id;
    if v_candidate.status <> 'ready' or v_candidate.extracted_at is null
      or v_candidate.extracted_at + v_source.freshness_ttl <= now() then
      raise exception 'knowledge_candidate_stale' using errcode = '55000';
    end if;
    update public.knowledge_sources as source
    set current_version_id = v_candidate.id,
        approved_version_id = v_candidate.id,
        status = 'ready',
        progress = 100,
        latest_error_code = null,
        approved_at = now(),
        approved_by = (select auth.uid()),
        freshness_checked_at = v_candidate.extracted_at,
        fresh_until = v_candidate.extracted_at + source.freshness_ttl,
        updated_at = now()
    where source.id = v_source.id;
  else
    -- Approving a removal takes the source out of production.
    update public.knowledge_sources as source
    set publication_status = 'disabled',
        disabled_at = now(),
        disabled_by = (select auth.uid()),
        updated_at = now()
    where source.id = v_source.id;
  end if;

  update public.knowledge_change_reviews
  set status = 'approved', decided_by = (select auth.uid()), decided_at = now(),
      decision_note = v_note, acknowledged_risks = v_acknowledged
  where id = v_review.id;
  insert into public.knowledge_change_review_events (organization_id, review_id, action, actor_user_id, note, details)
  values (v_review.organization_id, v_review.id, 'approved', (select auth.uid()), v_note,
    jsonb_build_object('acknowledged_risks', to_jsonb(v_acknowledged)));
  return v_review.id;
end;
$$;

create function public.reject_knowledge_change(p_review_id uuid, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.knowledge_change_reviews;
  v_note text;
begin
  v_review := private.lock_knowledge_review(p_review_id);
  v_note := private.require_knowledge_note(p_note);
  if v_review.status <> 'pending' then
    raise exception 'knowledge_review_transition_invalid' using errcode = '55000';
  end if;

  -- Rejecting a removal keeps the approved version (it still has to be fresh
  -- to be served). Rejecting a content change leaves production as it is.
  if v_review.kind = 'source_removed' then
    update public.knowledge_sources as source
    set current_version_id = v_review.base_version_id,
        status = 'ready',
        progress = 100,
        latest_error_code = null,
        updated_at = now()
    where source.id = v_review.source_id
      and source.approved_version_id = v_review.base_version_id;
  end if;

  update public.knowledge_change_reviews
  set status = 'rejected', decided_by = (select auth.uid()), decided_at = now(),
      decision_note = v_note
  where id = v_review.id;
  insert into public.knowledge_change_review_events (organization_id, review_id, action, actor_user_id, note)
  values (v_review.organization_id, v_review.id, 'rejected', (select auth.uid()), v_note);
  return v_review.id;
end;
$$;

create function public.rollback_knowledge_change(p_review_id uuid, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.knowledge_change_reviews;
  v_source public.knowledge_sources;
  v_note text;
begin
  v_review := private.lock_knowledge_review(p_review_id);
  v_note := private.require_knowledge_note(p_note);
  if v_review.status <> 'approved' or v_review.base_version_id is null then
    raise exception 'knowledge_rollback_unavailable' using errcode = '55000';
  end if;

  select source.* into v_source
  from public.knowledge_sources as source
  where source.id = v_review.source_id
  for update;

  if v_review.kind = 'content_changed' then
    if v_source.publication_status <> 'approved'
      or v_source.approved_version_id is distinct from v_review.candidate_version_id then
      raise exception 'knowledge_rollback_unavailable' using errcode = '55000';
    end if;
  elsif v_source.publication_status <> 'disabled' then
    raise exception 'knowledge_rollback_unavailable' using errcode = '55000';
  end if;
  if exists (
    select 1 from public.ingestion_jobs as job
    where job.source_id = v_source.id and job.status in ('pending', 'processing')
  ) then
    raise exception 'knowledge_rollback_unavailable' using errcode = '55000';
  end if;

  -- The previously approved version returns, with a new freshness window
  -- because a human re-approved it now.
  update public.knowledge_sources as source
  set publication_status = 'approved',
      current_version_id = v_review.base_version_id,
      approved_version_id = v_review.base_version_id,
      status = 'ready',
      progress = 100,
      latest_error_code = null,
      approved_at = now(),
      approved_by = (select auth.uid()),
      disabled_at = null,
      disabled_by = null,
      freshness_checked_at = now(),
      fresh_until = now() + source.freshness_ttl,
      updated_at = now()
  where source.id = v_source.id;

  update public.knowledge_change_reviews
  set status = 'rolled_back', rolled_back_by = (select auth.uid()), rolled_back_at = now()
  where id = v_review.id;
  insert into public.knowledge_change_review_events (organization_id, review_id, action, actor_user_id, note)
  values (v_review.organization_id, v_review.id, 'rolled_back', (select auth.uid()), v_note);
  return v_review.id;
end;
$$;

-- Freshness schedule: a source's recrawl period. A shorter period also
-- shortens the current window; a longer one only applies from the next crawl.
create function public.set_knowledge_source_freshness(p_source_id uuid, p_ttl_hours integer)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source public.knowledge_sources;
  v_ttl interval;
begin
  if p_ttl_hours is null or p_ttl_hours not between 1 and 8760 then
    raise exception 'knowledge_freshness_invalid' using errcode = '22023';
  end if;
  v_ttl := make_interval(hours => p_ttl_hours);
  select source.* into v_source
  from public.knowledge_sources as source
  where source.id = p_source_id
  for update;
  if not found or not (select private.has_organization_role(
    v_source.organization_id, array['owner', 'admin', 'editor'])) then
    raise exception 'knowledge_permission_denied' using errcode = '42501';
  end if;

  update public.knowledge_sources as source
  set freshness_ttl = v_ttl,
      fresh_until = case when source.freshness_checked_at is null then source.fresh_until
        else least(source.fresh_until, source.freshness_checked_at + v_ttl) end,
      next_recrawl_at = case when source.source_type in ('site', 'url')
        then coalesce(source.last_crawled_at, now()) + v_ttl else null end,
      updated_at = now()
  where source.id = v_source.id
  returning source.next_recrawl_at into v_source.next_recrawl_at;
  return v_source.next_recrawl_at;
end;
$$;

revoke all on function private.guard_knowledge_change_review() from public, anon, authenticated, service_role;
revoke all on function private.guard_knowledge_change_review_event() from public, anon, authenticated, service_role;
revoke all on function private.knowledge_version_digest(uuid) from public, anon, authenticated, service_role;
revoke all on function private.knowledge_change_impact(uuid, uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function private.knowledge_risk_flags(text, jsonb) from public, anon, authenticated, service_role;
revoke all on function private.open_knowledge_change_review(public.knowledge_sources, text, uuid, text) from public, anon, authenticated, service_role;
revoke all on function private.lock_knowledge_review(uuid) from public, anon, authenticated, service_role;
revoke all on function private.require_knowledge_note(text) from public, anon, authenticated, service_role;

revoke all on function public.complete_ingestion_job(uuid, bigint) from public, anon, authenticated;
grant execute on function public.complete_ingestion_job(uuid, bigint) to service_role;
revoke all on function public.fail_ingestion_job(uuid, bigint, text, boolean, integer) from public, anon, authenticated;
grant execute on function public.fail_ingestion_job(uuid, bigint, text, boolean, integer) to service_role;
revoke all on function public.set_knowledge_source_lifecycle(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.set_knowledge_source_lifecycle(uuid, text) to authenticated;

revoke all on function public.approve_knowledge_change(uuid, text[], text) from public, anon, authenticated, service_role;
revoke all on function public.reject_knowledge_change(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.rollback_knowledge_change(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.set_knowledge_source_freshness(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.approve_knowledge_change(uuid, text[], text) to authenticated;
grant execute on function public.reject_knowledge_change(uuid, text) to authenticated;
grant execute on function public.rollback_knowledge_change(uuid, text) to authenticated;
grant execute on function public.set_knowledge_source_freshness(uuid, integer) to authenticated;
