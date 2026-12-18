-- P3.4: apply the same correction scope to subject requests, signed
-- downloads and retention. CREATE OR REPLACE preserves the private ACLs.
update private.personal_data_inventory
set erasure = 'delete',
    note = 'Correction links and their FAQ content are exported with the visitor and deleted with the conversation, including versions, chunks and ingestion jobs.'
where table_name = 'knowledge_corrections';

create or replace function private.erase_subjects(
  p_organization_id uuid,
  p_visitor_ids uuid[],
  p_conversation_ids uuid[],
  p_conversion_session_ids uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  visitors uuid[];
  conversations uuid[];
  sessions uuid[];
  widget_sessions uuid[];
  qualifications uuid[];
  jobs uuid[];
  correction_sources uuid[];
  counts jsonb := '{}'::jsonb;
  n bigint;
begin
  if p_organization_id is null then
    raise exception 'organization_required' using errcode = '22023';
  end if;

  select coalesce(array_agg(v.id), '{}') into visitors
  from public.visitor_identities v
  where v.organization_id = p_organization_id
    and (v.id = any(coalesce(p_visitor_ids, '{}'))
      or v.id in (
        select c.visitor_id from public.conversations c
        where c.organization_id = p_organization_id
          and c.id = any(coalesce(p_conversation_ids, '{}'))
      ));

  -- A visitor erased by request loses every conversation; retention passes the
  -- expired conversations only and keeps the visitor's newer ones.
  select coalesce(array_agg(c.id), '{}') into conversations
  from public.conversations c
  where c.organization_id = p_organization_id
    and (c.id = any(coalesce(p_conversation_ids, '{}'))
      or c.visitor_id = any(coalesce(p_visitor_ids, '{}')));

  select coalesce(array_agg(s.id), '{}') into sessions
  from public.conversion_sessions s
  where s.organization_id = p_organization_id
    and (s.id = any(coalesce(p_conversion_session_ids, '{}'))
      or s.conversation_id = any(conversations));

  select coalesce(array_agg(vs.widget_session_id), '{}') into widget_sessions
  from public.visitor_sessions vs
  where vs.organization_id = p_organization_id
    and vs.visitor_id = any(coalesce(p_visitor_ids, '{}'));

  select coalesce(array_agg(q.id), '{}') into qualifications
  from public.lead_qualifications q
  where q.organization_id = p_organization_id and q.conversation_id = any(conversations);

  select coalesce(array_agg(j.id), '{}') into jobs
  from public.connector_jobs j
  where j.organization_id = p_organization_id and j.qualification_id = any(qualifications);

  -- Analytics keep their counts; links to the session and lead are replaced by
  -- a random id per old session, so a journey stays one journey but no longer
  -- points at a person.
  with mapping as (
    select distinct e.session_id as old_id, gen_random_uuid() as new_id
    from public.analytics_events e
    where e.organization_id = p_organization_id
      and (e.session_id = any(widget_sessions) or e.session_id = any(sessions)
        or e.lead_id = any(conversations) or e.lead_id = any(qualifications)
        or e.lead_id = any(sessions))
  )
  update public.analytics_events e
  set session_id = mapping.new_id, lead_id = null
  from mapping
  where e.organization_id = p_organization_id and e.session_id = mapping.old_id;
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('analytics_events_anonymized', n);

  delete from public.connector_runs r
  where r.organization_id = p_organization_id and r.job_id = any(jobs);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('connector_runs', n);

  delete from public.external_appointments a
  where a.organization_id = p_organization_id and a.qualification_id = any(qualifications);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('external_appointments', n);

  delete from public.external_lead_links l
  where l.organization_id = p_organization_id and l.qualification_id = any(qualifications);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('external_lead_links', n);

  delete from public.connector_jobs j
  where j.organization_id = p_organization_id and j.id = any(jobs);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('connector_jobs', n);

  delete from public.lead_qualifications q
  where q.organization_id = p_organization_id and q.id = any(qualifications);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('lead_qualifications', n);

  delete from public.instant_results r
  where r.organization_id = p_organization_id and r.session_id = any(sessions);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('instant_results', n);

  delete from public.conversion_completion_events e
  where e.organization_id = p_organization_id and e.session_id = any(sessions);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('conversion_completion_events', n);

  delete from public.conversion_sessions s
  where s.organization_id = p_organization_id and s.id = any(sessions);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('conversion_sessions', n);

  -- Lock the subjects before collecting corrections. A concurrent correction
  -- must not acquire a new conversation FK between this read and erasure.
  perform 1 from public.conversations c
  where c.organization_id = p_organization_id and c.id = any(conversations)
  order by c.id for update;

  -- Each correction owns a unique FAQ link. Never match a source by text.
  -- Lock the FAQ before detaching version references (ON DELETE RESTRICT).
  select coalesce(array_agg(target.id), '{}') into correction_sources
  from (
    select s.id
    from public.knowledge_corrections k
    join public.conversations c on c.organization_id = k.organization_id
      and c.site_id = k.site_id and c.id = k.conversation_id
    join public.knowledge_sources s on s.organization_id = k.organization_id
      and s.site_id = k.site_id and s.id = k.source_id and s.source_type = 'faq'
    where k.organization_id = p_organization_id and c.id = any(conversations)
    order by s.id for update of s, k
  ) target;

  delete from public.agent_version_sources a
  using public.knowledge_sources s
  where a.organization_id = p_organization_id and a.source_id = any(correction_sources)
    and s.organization_id = a.organization_id and s.site_id = a.site_id and s.id = a.source_id;

  -- Cascades remove the unique correction, versions, documents, chunks
  -- (including embeddings) and ingestion jobs. FAQ inputs are inline text.
  delete from public.knowledge_sources s
  where s.organization_id = p_organization_id and s.id = any(correction_sources)
    and s.source_type = 'faq';
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('knowledge_corrections', n, 'knowledge_sources', n);

  delete from public.messages m
  where m.organization_id = p_organization_id and m.conversation_id = any(conversations);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('messages', n);

  delete from public.conversations c
  where c.organization_id = p_organization_id and c.id = any(conversations);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('conversations', n);

  delete from public.widget_sessions w
  where w.organization_id = p_organization_id and w.id = any(widget_sessions);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('widget_sessions', n);

  delete from public.visitor_identities v
  where v.organization_id = p_organization_id
    and v.id = any(coalesce(p_visitor_ids, '{}'));
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('visitor_identities', n);

  return counts;
end;
$$;

-- Subject export (KVKK article 11 access right): everything held about the
-- subjects in one tenant, as JSON. Secret hashes and internal ids of other
-- people are left out.
create or replace function private.build_subject_export(
  p_organization_id uuid,
  p_visitor_ids uuid[],
  p_conversion_session_ids uuid[]
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with conv as (
    select c.* from public.conversations c
    where c.organization_id = p_organization_id
      and c.visitor_id = any(coalesce(p_visitor_ids, '{}'))
  ), sess as (
    select s.* from public.conversion_sessions s
    where s.organization_id = p_organization_id
      and (s.id = any(coalesce(p_conversion_session_ids, '{}'))
        or s.conversation_id in (select id from conv))
  )
  select jsonb_build_object(
    'format', 'cael.subject-export.v1',
    'generated_at', now(),
    'visitors', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id, 'created_at', v.created_at, 'last_seen_at', v.last_seen_at,
        'memory_consent_at', v.memory_consent_at,
        'memory_consent_text_version', v.memory_consent_text_version
      ) order by v.created_at)
      from public.visitor_identities v
      where v.organization_id = p_organization_id and v.id = any(coalesce(p_visitor_ids, '{}'))
    ), '[]'::jsonb),
    'consents', coalesce((
      select jsonb_agg(jsonb_build_object(
        'purpose', k.purpose, 'granted', k.granted, 'text_version', k.text_version,
        'source', k.source, 'recorded_at', k.recorded_at
      ) order by k.recorded_at)
      from public.visitor_consents k
      where k.organization_id = p_organization_id and k.visitor_id = any(coalesce(p_visitor_ids, '{}'))
    ), '[]'::jsonb),
    'conversations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'created_at', c.created_at, 'status', c.status,
        'summary', c.summary, 'lead_context', c.lead_context,
        'messages', coalesce((
          select jsonb_agg(jsonb_build_object(
            'role', m.role, 'sender', m.sender_type, 'body', m.body, 'created_at', m.created_at
          ) order by m.created_at, m.id)
          from public.messages m
          where m.organization_id = p_organization_id and m.conversation_id = c.id
        ), '[]'::jsonb)
      ) order by c.created_at)
      from conv c
    ), '[]'::jsonb),
    'knowledge_corrections', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', k.id, 'created_at', k.created_at, 'conversation_id', c.id, 'message_id', m.id,
        'source', jsonb_build_object(
          'id', s.id, 'name', s.name, 'source_type', s.source_type,
          'versions', coalesce((
            select jsonb_agg(jsonb_build_object(
              'version_number', v.version_number, 'created_at', v.created_at,
              'input_text', v.input_text,
              -- Ingestion clears input_text. Reconstruct the retained content
              -- without disclosing vectors, internal hashes or staff IDs.
              'chunks', coalesce((
                select jsonb_agg(ch.content order by ch.document_id, ch.ordinal)
                from public.chunks ch
                where ch.organization_id = v.organization_id and ch.site_id = v.site_id
                  and ch.source_id = v.source_id and ch.version_id = v.id
              ), '[]'::jsonb)
            ) order by v.version_number)
            from public.knowledge_versions v
            where v.organization_id = s.organization_id and v.site_id = s.site_id
              and v.source_id = s.id
          ), '[]'::jsonb)
        )
      ) order by k.created_at, k.id)
      from conv c
      join public.knowledge_corrections k on k.organization_id = c.organization_id
        and k.site_id = c.site_id and k.conversation_id = c.id
      join public.knowledge_sources s on s.organization_id = k.organization_id
        and s.site_id = k.site_id and s.id = k.source_id and s.source_type = 'faq'
      left join public.messages m on m.organization_id = c.organization_id
        and m.conversation_id = c.id and m.id = k.message_id
    ), '[]'::jsonb),
    'forms', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'status', s.status, 'surface', s.surface, 'created_at', s.created_at,
        'submitted_at', s.submitted_at, 'answers', s.answers,
        'consent_receipts', s.consent_receipts,
        'fields', coalesce((
          select jsonb_object_agg(f.field_id, f.value)
          from public.conversion_session_fields f
          where f.organization_id = p_organization_id and f.session_id = s.id
        ), '{}'::jsonb)
      ) order by s.created_at)
      from sess s
    ), '[]'::jsonb),
    'results', coalesce((
      select jsonb_agg(jsonb_build_object(
        'created_at', r.created_at, 'inputs', r.minimized_inputs,
        'sections', r.deterministic_sections, 'narrative', r.ai_narrative
      ) order by r.created_at)
      from public.instant_results r
      where r.organization_id = p_organization_id and r.session_id in (select id from sess)
    ), '[]'::jsonb),
    'qualifications', coalesce((
      select jsonb_agg(jsonb_build_object(
        'created_at', q.created_at, 'score', q.score, 'band', q.band,
        'reason_codes', q.reason_codes, 'summary', q.narrative_summary,
        'route', q.recommended_route
      ) order by q.created_at)
      from public.lead_qualifications q
      where q.organization_id = p_organization_id and q.conversation_id in (select id from conv)
    ), '[]'::jsonb),
    'appointments', coalesce((
      select jsonb_agg(jsonb_build_object('starts_at', a.starts_at, 'status', a.status) order by a.starts_at)
      from public.external_appointments a
      join public.lead_qualifications q on q.id = a.qualification_id
      where a.organization_id = p_organization_id and q.conversation_id in (select id from conv)
    ), '[]'::jsonb),
    'external_records', coalesce((
      select count(*) from public.external_lead_links l
      join public.lead_qualifications q on q.id = l.qualification_id
      where l.organization_id = p_organization_id and q.conversation_id in (select id from conv)
    ), 0)
  );
$$;
