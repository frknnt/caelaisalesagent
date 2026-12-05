-- P3.4: KVKK data rights, retention, signed export links and support access.
--
-- Personal data of a website visitor (the data subject) lives in the identity
-- tables (visitor_identities, visitor_sessions, widget_sessions), the channel
-- tables (conversations, messages, conversion sessions and answers, results,
-- deliveries) and the downstream lead tables (qualifications, connector jobs,
-- external links and appointments). One function, private.erase_subjects,
-- removes all of it for one tenant and anonymizes the PII-free analytics rows.
-- Data subject requests, the retention job and the export link all call it or
-- its export twin. Every write runs as a security definer with an explicit
-- organization filter; the browser never calls these with the service role.

-- Inventory -------------------------------------------------------------------

-- Where personal data lives and what erasure does with it. A pgTAP test fails
-- when a new public table that links to a visitor is missing from this list.
create table private.personal_data_inventory (
  table_name text primary key check (table_name ~ '^[a-z][a-z0-9_]{0,62}$'),
  category text not null check (category in ('identity', 'channel', 'lead', 'consent', 'analytics', 'evidence')),
  erasure text not null check (erasure in ('delete', 'anonymize', 'retain_no_pii')),
  note text not null check (char_length(note) between 1 and 200)
);

insert into private.personal_data_inventory (table_name, category, erasure, note) values
  ('visitor_identities', 'identity', 'delete', 'Anonymous visitor and secret hash'),
  ('visitor_sessions', 'identity', 'delete', 'Link from technical session to visitor'),
  ('widget_sessions', 'identity', 'delete', 'Technical session with page context and origin'),
  ('visitor_consents', 'consent', 'delete', 'Memory consent history of the visitor'),
  ('conversations', 'channel', 'delete', 'Chat thread, summary and lead context'),
  ('messages', 'channel', 'delete', 'Visitor and assistant message bodies'),
  ('conversation_notes', 'channel', 'delete', 'Internal notes about the conversation'),
  ('conversation_reads', 'channel', 'delete', 'Read cursor of a team member'),
  ('conversation_tool_events', 'channel', 'delete', 'Tool call summaries'),
  ('inbox_notification_outbox', 'channel', 'delete', 'Team notification about the conversation'),
  ('conversion_sessions', 'channel', 'delete', 'Form answers and consent receipts'),
  ('conversion_session_fields', 'channel', 'delete', 'Shared form field values'),
  ('conversion_completion_events', 'channel', 'delete', 'Completed form marker'),
  ('instant_results', 'channel', 'delete', 'Result computed from visitor inputs'),
  ('instant_result_shares', 'channel', 'delete', 'Share link of a result'),
  ('instant_result_deliveries', 'channel', 'delete', 'Result e-mail delivery and consent'),
  ('lead_qualifications', 'lead', 'delete', 'Score, dossier and narrative'),
  ('lead_route_decisions', 'lead', 'delete', 'Route chosen for the lead'),
  ('connector_jobs', 'lead', 'delete', 'Outbound CRM or calendar payload'),
  ('connector_runs', 'lead', 'delete', 'Delivery attempts of a connector job'),
  ('external_lead_links', 'lead', 'delete', 'Contact id in the external CRM'),
  ('external_appointments', 'lead', 'delete', 'Booked appointment'),
  ('analytics_events', 'analytics', 'anonymize', 'PII-free events; session and lead links are cut'),
  ('audit_events', 'evidence', 'retain_no_pii', 'Codes and identifiers only, retention window applies'),
  ('usage_ledger', 'evidence', 'retain_no_pii', 'Billing evidence with opaque keys');

revoke all on table private.personal_data_inventory from public, anon, authenticated, service_role;
grant select on table private.personal_data_inventory to service_role;

-- Helpers ---------------------------------------------------------------------

create function private.is_privacy_officer(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_organization_role(p_organization_id, array['owner', 'admin']);
$$;

-- E-mail: lower-case and trimmed. Phone: digits only, at least seven. Anything
-- else is not a contact value and matches nothing.
create function private.normalize_contact(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_value is null then null
    when position('@' in p_value) > 1
      and lower(btrim(p_value)) ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then lower(btrim(p_value))
    when btrim(p_value) ~ '^[+0-9 ().-]{7,32}$'
      and char_length(regexp_replace(p_value, '[^0-9]', '', 'g')) between 7 and 15
      then regexp_replace(p_value, '[^0-9]', '', 'g')
    else null
  end;
$$;

-- Keyed by tenant so the same contact hashes differently in each tenant.
create function private.contact_hash(p_organization_id uuid, p_normalized text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(p_organization_id::text || ':' || p_normalized, 'UTF8')), 'hex');
$$;

create function private.jsonb_has_contact(p_value jsonb, p_normalized text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_value is not null and exists (
    select 1
    from jsonb_path_query(p_value, 'strict $.**') as item (value)
    where jsonb_typeof(item.value) = 'string'
      and private.normalize_contact(item.value #>> '{}') = p_normalized
  );
$$;

-- Evidence counts: table or metric codes mapped to non-negative numbers or flags.
create function private.is_count_map(p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_value) = 'object'
    and octet_length(p_value::text) <= 4096
    and not exists (
      select 1 from jsonb_each(p_value) as entry (key, value)
      where entry.key !~ '^[a-z][a-z0-9_]{0,62}$'
        or not (
          (jsonb_typeof(entry.value) = 'number' and (entry.value #>> '{}')::numeric >= 0)
          or jsonb_typeof(entry.value) = 'boolean'
        )
    );
$$;

-- Erasure ---------------------------------------------------------------------

-- Removes every identity, channel and lead row of the given subjects inside one
-- tenant and anonymizes their analytics events. Re-running it is a no-op.
-- Returns row counts per table (codes and numbers only).
create function private.erase_subjects(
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
create function private.build_subject_export(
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

-- Data subject requests ---------------------------------------------------------

create table public.data_subject_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind text not null check (kind in ('access_export', 'erasure')),
  status text not null default 'received'
    check (status in ('received', 'verified', 'completed', 'rejected')),
  -- Tenant-keyed SHA-256 of the normalized contact. The contact itself is not stored.
  contact_hash text check (contact_hash ~ '^[0-9a-f]{64}$'),
  subject_visitor_ids uuid[] not null default '{}',
  subject_conversion_session_ids uuid[] not null default '{}',
  received_at timestamptz not null default now(),
  -- KVKK article 13: answer within thirty days.
  due_at timestamptz not null default now() + interval '30 days',
  verification_method text
    check (verification_method in ('email_confirmation', 'phone_confirmation', 'identity_document', 'account_owner')),
  verified_at timestamptz,
  verified_by uuid references public.profiles (id) on delete set null,
  completed_at timestamptz,
  completed_by uuid references public.profiles (id) on delete set null,
  rejection_reason text
    check (rejection_reason in ('identity_not_verified', 'duplicate_request', 'legal_obligation', 'withdrawn')),
  -- Row counts per table: codes and numbers only.
  result jsonb not null default '{}'::jsonb check (private.is_count_map(result)),
  created_by uuid references public.profiles (id) on delete set null,
  unique (organization_id, id),
  check (contact_hash is not null or cardinality(subject_visitor_ids) > 0
    or cardinality(subject_conversion_session_ids) > 0),
  check ((verified_at is null) = (verification_method is null)),
  check (status not in ('verified', 'completed') or verified_at is not null),
  check ((status = 'completed') = (completed_at is not null)),
  check ((status = 'rejected') = (rejection_reason is not null))
);

create index data_subject_requests_organization_idx
  on public.data_subject_requests (organization_id, received_at desc);
create index data_subject_requests_verified_by_idx on public.data_subject_requests (verified_by);
create index data_subject_requests_completed_by_idx on public.data_subject_requests (completed_by);
create index data_subject_requests_created_by_idx on public.data_subject_requests (created_by);

-- Short-lived signed link the tenant sends to the subject. Only the SHA-256 of
-- the random token is stored.
create table public.data_subject_export_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  request_id uuid not null,
  token_hash text not null unique check (token_hash ~ '^[A-Za-z0-9_-]{43}$'),
  expires_at timestamptz not null,
  max_downloads smallint not null default 3 check (max_downloads between 1 and 10),
  download_count smallint not null default 0 check (download_count >= 0),
  revoked_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (expires_at > created_at and expires_at <= created_at + interval '7 days 5 minutes'),
  check (download_count <= max_downloads),
  foreign key (organization_id, request_id)
    references public.data_subject_requests (organization_id, id) on delete cascade
);

create index data_subject_export_links_request_idx
  on public.data_subject_export_links (organization_id, request_id);
create index data_subject_export_links_created_by_idx on public.data_subject_export_links (created_by);

alter table public.data_subject_requests enable row level security;
alter table public.data_subject_export_links enable row level security;

create policy data_subject_requests_select_officer
on public.data_subject_requests for select to authenticated
using ((select private.is_privacy_officer(organization_id)));

create policy data_subject_export_links_select_officer
on public.data_subject_export_links for select to authenticated
using ((select private.is_privacy_officer(organization_id)));

revoke all on table public.data_subject_requests from public, anon, authenticated, service_role;
revoke all on table public.data_subject_export_links from public, anon, authenticated, service_role;
grant select on table public.data_subject_requests to authenticated, service_role;
grant select (id, organization_id, request_id, expires_at, max_downloads, download_count, revoked_at, created_at)
  on table public.data_subject_export_links to authenticated, service_role;

create function private.require_privacy_officer(p_organization_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_organization_id is null or not private.is_privacy_officer(p_organization_id) then
    raise exception 'privacy_officer_required' using errcode = '42501';
  end if;
end;
$$;

create function public.create_data_subject_request(
  p_organization_id uuid,
  p_kind text,
  p_contact text default null,
  p_conversation_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized text := private.normalize_contact(p_contact);
  sessions uuid[] := '{}';
  visitors uuid[] := '{}';
  request_id uuid;
begin
  perform private.require_privacy_officer(p_organization_id);
  if p_kind not in ('access_export', 'erasure') then
    raise exception 'invalid_request_kind' using errcode = '22023';
  end if;
  if p_contact is not null and normalized is null then
    raise exception 'invalid_contact' using errcode = '22023';
  end if;
  if normalized is null and p_conversation_id is null then
    raise exception 'subject_required' using errcode = '22023';
  end if;

  if p_conversation_id is not null then
    select coalesce(array_agg(c.visitor_id), '{}') into visitors
    from public.conversations c
    where c.organization_id = p_organization_id and c.id = p_conversation_id;
    if cardinality(visitors) = 0 then
      raise exception 'conversation_not_found' using errcode = '22023';
    end if;
  end if;

  if normalized is not null then
    select coalesce(array_agg(distinct s.id), '{}') into sessions
    from public.conversion_sessions s
    where s.organization_id = p_organization_id
      and (private.jsonb_has_contact(s.answers, normalized)
        or exists (
          select 1 from public.conversion_session_fields f
          where f.organization_id = p_organization_id and f.session_id = s.id
            and private.jsonb_has_contact(f.value, normalized)
        ));

    select coalesce(array_agg(distinct x.visitor_id), '{}') into visitors
    from (
      select unnest(visitors) as visitor_id
      union
      select c.visitor_id from public.conversations c
      where c.organization_id = p_organization_id
        and (c.id in (select s.conversation_id from public.conversion_sessions s
               where s.organization_id = p_organization_id and s.id = any(sessions))
          or private.jsonb_has_contact(c.lead_context, normalized)
          or exists (
            select 1 from public.messages m
            where m.organization_id = p_organization_id and m.conversation_id = c.id
              and m.role = 'visitor'
              and case when position('@' in normalized) > 0
                then position(normalized in lower(m.body)) > 0
                else position(normalized in regexp_replace(m.body, '[^0-9]', '', 'g')) > 0
              end
          ))
    ) as x;
  end if;

  insert into public.data_subject_requests (
    organization_id, kind, contact_hash, subject_visitor_ids,
    subject_conversion_session_ids, created_by
  ) values (
    p_organization_id, p_kind,
    case when normalized is not null then private.contact_hash(p_organization_id, normalized) end,
    visitors, sessions, (select auth.uid())
  )
  returning id into request_id;

  perform private.write_row_audit(p_organization_id, 'privacy.request_created',
    'data_subject_request', request_id,
    jsonb_build_object('kind', p_kind, 'visitor_count', cardinality(visitors),
      'form_count', cardinality(sessions)));
  return request_id;
end;
$$;

create function public.verify_data_subject_request(p_request_id uuid, p_method text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.data_subject_requests;
begin
  select * into request from public.data_subject_requests where id = p_request_id for update;
  perform private.require_privacy_officer(request.organization_id);
  if request.status <> 'received' then
    raise exception 'request_not_pending' using errcode = '22023';
  end if;
  if p_method not in ('email_confirmation', 'phone_confirmation', 'identity_document', 'account_owner') then
    raise exception 'invalid_verification_method' using errcode = '22023';
  end if;
  update public.data_subject_requests
  set status = 'verified', verification_method = p_method, verified_at = now(),
      verified_by = (select auth.uid())
  where id = p_request_id;
  perform private.write_row_audit(request.organization_id, 'privacy.request_verified',
    'data_subject_request', p_request_id, jsonb_build_object('method', p_method));
end;
$$;

create function public.reject_data_subject_request(p_request_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.data_subject_requests;
begin
  select * into request from public.data_subject_requests where id = p_request_id for update;
  perform private.require_privacy_officer(request.organization_id);
  if request.status not in ('received', 'verified') then
    raise exception 'request_closed' using errcode = '22023';
  end if;
  if p_reason not in ('identity_not_verified', 'duplicate_request', 'legal_obligation', 'withdrawn') then
    raise exception 'invalid_rejection_reason' using errcode = '22023';
  end if;
  update public.data_subject_requests
  set status = 'rejected', rejection_reason = p_reason
  where id = p_request_id;
  perform private.write_row_audit(request.organization_id, 'privacy.request_rejected',
    'data_subject_request', p_request_id, jsonb_build_object('reason', p_reason));
end;
$$;

-- Uploaded files must be removed through the Storage API before the rows; the
-- server lists them here, removes them and then completes the erasure.
create function public.data_subject_storage_objects(p_request_id uuid)
returns table (bucket_id text, name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  request public.data_subject_requests;
begin
  select * into request from public.data_subject_requests where id = p_request_id;
  perform private.require_privacy_officer(request.organization_id);
  return query
  select o.bucket_id, o.name
  from storage.objects o
  join public.conversion_sessions s
    on o.name like s.organization_id::text || '/' || s.site_id::text || '/' || s.id::text || '/%'
  where o.bucket_id = 'conversion-uploads'
    and s.organization_id = request.organization_id
    and (s.id = any(request.subject_conversion_session_ids)
      or s.conversation_id in (
        select c.id from public.conversations c
        where c.organization_id = request.organization_id
          and c.visitor_id = any(request.subject_visitor_ids)
      ));
end;
$$;

create function public.complete_data_subject_erasure(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.data_subject_requests;
  counts jsonb;
begin
  select * into request from public.data_subject_requests where id = p_request_id for update;
  perform private.require_privacy_officer(request.organization_id);
  if request.kind <> 'erasure' then
    raise exception 'request_kind_mismatch' using errcode = '22023';
  end if;
  if request.status = 'completed' then
    return request.result;
  end if;
  if request.status <> 'verified' then
    raise exception 'request_not_verified' using errcode = '22023';
  end if;
  if exists (select 1 from public.data_subject_storage_objects(p_request_id)) then
    raise exception 'storage_objects_remaining' using errcode = '55000';
  end if;

  counts := private.erase_subjects(request.organization_id, request.subject_visitor_ids,
    '{}', request.subject_conversion_session_ids);

  update public.data_subject_requests
  set status = 'completed', completed_at = now(), completed_by = (select auth.uid()),
      result = counts
  where id = p_request_id;
  perform private.write_row_audit(request.organization_id, 'privacy.erasure_completed',
    'data_subject_request', p_request_id,
    jsonb_build_object('visitor_identities', coalesce((counts ->> 'visitor_identities')::int, 0),
      'conversations', coalesce((counts ->> 'conversations')::int, 0),
      'forms', coalesce((counts ->> 'conversion_sessions')::int, 0)));
  return counts;
end;
$$;

-- Returns the export to the privacy officer and records that it was answered.
create function public.export_data_subject_request(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.data_subject_requests;
  document jsonb;
begin
  select * into request from public.data_subject_requests where id = p_request_id for update;
  perform private.require_privacy_officer(request.organization_id);
  if request.kind <> 'access_export' then
    raise exception 'request_kind_mismatch' using errcode = '22023';
  end if;
  if request.status not in ('verified', 'completed') then
    raise exception 'request_not_verified' using errcode = '22023';
  end if;
  document := private.build_subject_export(request.organization_id,
    request.subject_visitor_ids, request.subject_conversion_session_ids);
  if request.status = 'verified' then
    update public.data_subject_requests
    set status = 'completed', completed_at = now(), completed_by = (select auth.uid()),
        result = jsonb_build_object(
          'visitors', jsonb_array_length(document -> 'visitors'),
          'conversations', jsonb_array_length(document -> 'conversations'),
          'forms', jsonb_array_length(document -> 'forms'))
    where id = p_request_id;
  end if;
  perform private.write_row_audit(request.organization_id, 'privacy.export_generated',
    'data_subject_request', p_request_id,
    jsonb_build_object('conversations', jsonb_array_length(document -> 'conversations')));
  return document;
end;
$$;

create function public.create_data_subject_export_link(
  p_request_id uuid,
  p_token_hash text,
  p_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.data_subject_requests;
  link_id uuid;
begin
  select * into request from public.data_subject_requests where id = p_request_id;
  perform private.require_privacy_officer(request.organization_id);
  if request.kind <> 'access_export' or request.status <> 'completed' then
    raise exception 'export_not_ready' using errcode = '22023';
  end if;
  -- Five minutes of tolerance for clock skew between the app server and the database.
  if p_expires_at is null or p_expires_at <= now()
    or p_expires_at > now() + interval '7 days' + interval '5 minutes' then
    raise exception 'invalid_link_expiry' using errcode = '22023';
  end if;
  insert into public.data_subject_export_links (organization_id, request_id, token_hash, expires_at, created_by)
  values (request.organization_id, p_request_id, p_token_hash, p_expires_at, (select auth.uid()))
  returning id into link_id;
  perform private.write_row_audit(request.organization_id, 'privacy.export_link_created',
    'data_subject_request', p_request_id, jsonb_build_object('link_id', link_id));
  return link_id;
end;
$$;

create function public.revoke_data_subject_export_link(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  link public.data_subject_export_links;
begin
  select * into link from public.data_subject_export_links where id = p_link_id for update;
  perform private.require_privacy_officer(link.organization_id);
  update public.data_subject_export_links set revoked_at = coalesce(revoked_at, now())
  where id = p_link_id;
  perform private.write_row_audit(link.organization_id, 'privacy.export_link_revoked',
    'data_subject_request', link.request_id, jsonb_build_object('link_id', p_link_id));
end;
$$;

-- Public download through the server (service role). Unknown, expired, revoked
-- and used-up links all return null alike.
create function public.consume_data_subject_export_link(p_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  link public.data_subject_export_links;
  request public.data_subject_requests;
begin
  select * into link from public.data_subject_export_links
  where token_hash = p_token_hash for update;
  if link.id is null or link.revoked_at is not null or link.expires_at <= now()
    or link.download_count >= link.max_downloads then
    return null;
  end if;
  select * into request from public.data_subject_requests
  where organization_id = link.organization_id and id = link.request_id;
  update public.data_subject_export_links set download_count = download_count + 1
  where id = link.id;
  perform private.write_row_audit(link.organization_id, 'privacy.export_downloaded',
    'data_subject_request', link.request_id, jsonb_build_object('link_id', link.id));
  return private.build_subject_export(request.organization_id,
    request.subject_visitor_ids, request.subject_conversion_session_ids);
end;
$$;

-- Retention -------------------------------------------------------------------

create table public.retention_policies (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  conversation_days integer not null default 365 check (conversation_days between 30 and 3650),
  inactive_visitor_days integer not null default 365 check (inactive_visitor_days between 30 and 3650),
  -- Longer than the 31 day offline window of P3.2.
  analytics_event_days integer not null default 400 check (analytics_event_days between 32 and 3650),
  widget_session_days integer not null default 30 check (widget_session_days between 1 and 365),
  audit_event_days integer not null default 730 check (audit_event_days between 365 and 3650),
  request_record_days integer not null default 1095 check (request_record_days between 365 and 3650),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

create index retention_policies_updated_by_idx on public.retention_policies (updated_by);

create table public.retention_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  run_key text not null check (run_key ~ '^[a-z][a-z0-9_.:-]{2,63}$'),
  cutoff_at timestamptz not null,
  counts jsonb not null check (private.is_count_map(counts)),
  completed_at timestamptz not null default now(),
  unique (organization_id, run_key)
);

create index retention_runs_organization_idx
  on public.retention_runs (organization_id, completed_at desc);

alter table public.retention_policies enable row level security;
alter table public.retention_runs enable row level security;

create policy retention_policies_select_member
on public.retention_policies for select to authenticated
using ((select private.is_organization_member(organization_id)));

create policy retention_runs_select_officer
on public.retention_runs for select to authenticated
using ((select private.is_privacy_officer(organization_id)));

revoke all on table public.retention_policies from public, anon, authenticated, service_role;
revoke all on table public.retention_runs from public, anon, authenticated, service_role;
grant select on table public.retention_policies to authenticated, service_role;
grant select on table public.retention_runs to authenticated, service_role;

create function private.effective_retention(p_organization_id uuid)
returns public.retention_policies
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p from public.retention_policies p where p.organization_id = p_organization_id),
    row(p_organization_id, 365, 365, 400, 30, 730, 1095, now(), null)::public.retention_policies
  );
$$;

create function public.set_retention_policy(
  p_organization_id uuid,
  p_conversation_days integer,
  p_inactive_visitor_days integer,
  p_analytics_event_days integer,
  p_widget_session_days integer,
  p_audit_event_days integer,
  p_request_record_days integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_privacy_officer(p_organization_id);
  insert into public.retention_policies (
    organization_id, conversation_days, inactive_visitor_days, analytics_event_days,
    widget_session_days, audit_event_days, request_record_days, updated_at, updated_by
  ) values (
    p_organization_id, p_conversation_days, p_inactive_visitor_days, p_analytics_event_days,
    p_widget_session_days, p_audit_event_days, p_request_record_days, now(), (select auth.uid())
  )
  on conflict (organization_id) do update set
    conversation_days = excluded.conversation_days,
    inactive_visitor_days = excluded.inactive_visitor_days,
    analytics_event_days = excluded.analytics_event_days,
    widget_session_days = excluded.widget_session_days,
    audit_event_days = excluded.audit_event_days,
    request_record_days = excluded.request_record_days,
    updated_at = excluded.updated_at,
    updated_by = excluded.updated_by;
  perform private.write_row_audit(p_organization_id, 'privacy.retention_policy_updated',
    'retention_policy', p_organization_id,
    jsonb_build_object('conversation_days', p_conversation_days,
      'inactive_visitor_days', p_inactive_visitor_days,
      'analytics_event_days', p_analytics_event_days));
end;
$$;

-- One retention pass for one tenant. The same run key returns the stored result
-- and deletes nothing again; a new run key over the same data finds nothing.
create function private.apply_retention(p_organization_id uuid, p_run_key text, p_now timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  policy public.retention_policies := private.effective_retention(p_organization_id);
  previous jsonb;
  expired_conversations uuid[];
  stale_visitors uuid[];
  counts jsonb;
  erased jsonb;
  n bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('cael.retention:' || p_organization_id::text, 0));
  select r.counts into previous from public.retention_runs r
  where r.organization_id = p_organization_id and r.run_key = p_run_key;
  if previous is not null then
    return previous || jsonb_build_object('replayed', true);
  end if;

  select coalesce(array_agg(c.id), '{}') into expired_conversations
  from public.conversations c
  where c.organization_id = p_organization_id
    and c.last_message_at < p_now - make_interval(days => policy.conversation_days);

  -- A visitor goes once it is inactive and has no conversation left after this pass.
  select coalesce(array_agg(v.id), '{}') into stale_visitors
  from public.visitor_identities v
  where v.organization_id = p_organization_id
    and v.last_seen_at < p_now - make_interval(days => policy.inactive_visitor_days)
    and not exists (
      select 1 from public.conversations c
      where c.organization_id = p_organization_id and c.visitor_id = v.id
        and not (c.id = any(expired_conversations))
    );

  erased := private.erase_subjects(p_organization_id, '{}', expired_conversations, '{}');
  counts := jsonb_build_object(
    'conversations', coalesce((erased ->> 'conversations')::int, 0),
    'messages', coalesce((erased ->> 'messages')::int, 0),
    'conversion_sessions', coalesce((erased ->> 'conversion_sessions')::int, 0));

  erased := private.erase_subjects(p_organization_id, stale_visitors, '{}', '{}');
  counts := counts || jsonb_build_object(
    'visitor_identities', coalesce((erased ->> 'visitor_identities')::int, 0));

  -- Standalone forms that never joined a conversation.
  erased := private.erase_subjects(p_organization_id, '{}', '{}', coalesce((
    select array_agg(s.id) from public.conversion_sessions s
    where s.organization_id = p_organization_id and s.conversation_id is null
      and s.updated_at < p_now - make_interval(days => policy.conversation_days)
  ), '{}'));
  counts := counts || jsonb_build_object(
    'standalone_forms', coalesce((erased ->> 'conversion_sessions')::int, 0));

  delete from public.widget_sessions w
  where w.organization_id = p_organization_id
    and w.expires_at < p_now - make_interval(days => policy.widget_session_days)
    and not exists (select 1 from public.visitor_sessions vs where vs.widget_session_id = w.id);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('widget_sessions', n);

  -- Context of a technical session is only needed while it is live.
  update public.widget_sessions w set page_context = null
  where w.organization_id = p_organization_id and w.page_context is not null
    and w.expires_at < p_now - make_interval(days => policy.widget_session_days);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('page_contexts_cleared', n);

  delete from public.analytics_events e
  where e.organization_id = p_organization_id
    and e.occurred_at < p_now - make_interval(days => policy.analytics_event_days);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('analytics_events', n);

  delete from public.instant_result_shares s
  where s.organization_id = p_organization_id
    and coalesce(s.revoked_at, s.expires_at) < p_now - interval '30 days';
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('result_shares', n);

  delete from public.inbox_notification_outbox o
  where o.organization_id = p_organization_id and o.delivered_at is not null
    and o.delivered_at < p_now - interval '30 days';
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('delivered_notifications', n);

  delete from public.data_subject_export_links l
  where l.organization_id = p_organization_id and l.expires_at < p_now - interval '30 days';
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('export_links', n);

  delete from public.data_subject_requests r
  where r.organization_id = p_organization_id and r.status in ('completed', 'rejected')
    and r.received_at < p_now - make_interval(days => policy.request_record_days);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('closed_requests', n);

  delete from public.audit_events a
  where a.organization_id = p_organization_id
    and a.occurred_at < p_now - make_interval(days => policy.audit_event_days);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('audit_events', n);

  insert into public.retention_runs (organization_id, run_key, cutoff_at, counts)
  values (p_organization_id, p_run_key, p_now, counts);
  perform private.write_row_audit(p_organization_id, 'privacy.retention_applied',
    'retention_policy', p_organization_id,
    jsonb_build_object('conversations', counts -> 'conversations',
      'visitor_identities', counts -> 'visitor_identities',
      'analytics_events', counts -> 'analytics_events'));
  return counts;
end;
$$;

-- Scheduled job entry point (server worker or pg_cron), service role only.
create function public.run_retention(p_run_key text, p_now timestamptz default now())
returns table (organization_id uuid, counts jsonb)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_run_key is null or p_run_key !~ '^[a-z][a-z0-9_.:-]{2,63}$' then
    raise exception 'invalid_run_key' using errcode = '22023';
  end if;
  if p_now > now() + interval '1 minute' then
    raise exception 'future_cutoff' using errcode = '22023';
  end if;
  return query
  select o.id, private.apply_retention(o.id, p_run_key, p_now)
  from public.organizations o
  order by o.id;
end;
$$;

-- Support access --------------------------------------------------------------

-- Cael support staff. Managed by the operator only (no API role writes it).
create table private.platform_support_staff (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  added_at timestamptz not null default now()
);
revoke all on table private.platform_support_staff from public, anon, authenticated, service_role;

create table public.support_access_grants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  support_user_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (reason in ('incident', 'configuration_help', 'data_request', 'billing_question')),
  granted_by uuid references public.profiles (id) on delete set null,
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  revoked_by uuid references public.profiles (id) on delete set null,
  check (expires_at > starts_at and expires_at <= starts_at + interval '72 hours')
);

create index support_access_grants_organization_idx
  on public.support_access_grants (organization_id, expires_at desc);
create index support_access_grants_support_user_idx
  on public.support_access_grants (support_user_id, expires_at desc);
create index support_access_grants_granted_by_idx on public.support_access_grants (granted_by);
create index support_access_grants_revoked_by_idx on public.support_access_grants (revoked_by);

alter table public.support_access_grants enable row level security;

create policy support_access_grants_select
on public.support_access_grants for select to authenticated
using (
  (select private.is_privacy_officer(organization_id))
  or support_user_id = (select auth.uid())
);

revoke all on table public.support_access_grants from public, anon, authenticated, service_role;
grant select on table public.support_access_grants to authenticated, service_role;

create function private.has_support_access(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.has_active_session()) and exists (
    select 1 from public.support_access_grants g
    join private.platform_support_staff s on s.user_id = g.support_user_id
    where g.organization_id = p_organization_id
      and g.support_user_id = (select auth.uid())
      and g.revoked_at is null and now() >= g.starts_at and now() < g.expires_at
  );
$$;

create function public.grant_support_access(
  p_organization_id uuid,
  p_support_user_id uuid,
  p_reason text,
  p_hours integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  grant_id uuid;
begin
  perform private.require_privacy_officer(p_organization_id);
  if not exists (select 1 from private.platform_support_staff s where s.user_id = p_support_user_id) then
    raise exception 'not_support_staff' using errcode = '22023';
  end if;
  if p_hours is null or p_hours not between 1 and 72 then
    raise exception 'invalid_support_window' using errcode = '22023';
  end if;
  insert into public.support_access_grants (organization_id, support_user_id, reason, granted_by, expires_at)
  values (p_organization_id, p_support_user_id, p_reason, (select auth.uid()),
    now() + make_interval(hours => p_hours))
  returning id into grant_id;
  perform private.write_row_audit(p_organization_id, 'support.access_granted',
    'support_access_grant', grant_id, jsonb_build_object('reason', p_reason, 'hours', p_hours));
  return grant_id;
end;
$$;

create function public.revoke_support_access(p_grant_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  found public.support_access_grants;
begin
  select * into found from public.support_access_grants where id = p_grant_id for update;
  perform private.require_privacy_officer(found.organization_id);
  update public.support_access_grants
  set revoked_at = coalesce(revoked_at, now()), revoked_by = coalesce(revoked_by, (select auth.uid()))
  where id = p_grant_id;
  perform private.write_row_audit(found.organization_id, 'support.access_revoked',
    'support_access_grant', p_grant_id, '{}'::jsonb);
end;
$$;

-- Support reads one conversation at a time and every read is audited.
create function public.support_read_conversation(p_organization_id uuid, p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  document jsonb;
begin
  if not private.has_support_access(p_organization_id) then
    raise exception 'support_access_required' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'id', c.id, 'status', c.status, 'handoff_state', c.handoff_state,
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object('role', m.role, 'body', m.body, 'created_at', m.created_at)
        order by m.created_at, m.id)
      from public.messages m
      where m.organization_id = p_organization_id and m.conversation_id = c.id
    ), '[]'::jsonb)
  ) into document
  from public.conversations c
  where c.organization_id = p_organization_id and c.id = p_conversation_id;
  if document is null then
    raise exception 'conversation_not_found' using errcode = '22023';
  end if;
  insert into public.audit_events (organization_id, actor_type, actor_user_id, action,
    entity_type, entity_id, outcome, metadata)
  values (p_organization_id, 'user', (select auth.uid()), 'support.conversation_read',
    'conversation', p_conversation_id, 'success', '{}'::jsonb);
  return document;
end;
$$;

-- Unified consent ledger: purpose, text version, time and source ---------------

-- One read model over the three places consent is recorded: widget memory
-- consent history, form consent receipts and result e-mail consent.
create function public.consent_ledger(p_organization_id uuid)
returns table (
  site_id uuid,
  subject_type text,
  subject_id uuid,
  purpose text,
  granted boolean,
  text_version text,
  source text,
  recorded_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_privacy_officer(p_organization_id);
  return query
  select k.site_id, 'visitor'::text, k.visitor_id, k.purpose, k.granted, k.text_version,
    k.source, k.recorded_at
  from public.visitor_consents k
  where k.organization_id = p_organization_id
  union all
  select s.site_id, 'form'::text, s.id, r.value ->> 'purpose', true, r.value ->> 'textVersion',
    coalesce(r.value ->> 'source', s.surface),
    coalesce((r.value ->> 'acceptedAt')::timestamptz, s.submitted_at)
  from public.conversion_sessions s
  cross join lateral jsonb_array_elements(coalesce(s.consent_receipts, '[]'::jsonb)) as r (value)
  where s.organization_id = p_organization_id
  union all
  select d.site_id, 'result_delivery'::text, d.result_id, d.consent_purpose, true,
    d.consent_text_version, d.consent_source, d.consented_at
  from public.instant_result_deliveries d
  where d.organization_id = p_organization_id and d.consent_purpose is not null
  order by 8 desc;
end;
$$;

revoke all on function public.consent_ledger(uuid) from public, anon, authenticated, service_role;
grant execute on function public.consent_ledger(uuid) to authenticated;

-- Grants ----------------------------------------------------------------------

revoke all on function private.is_privacy_officer(uuid) from public;
revoke all on function private.require_privacy_officer(uuid) from public;
revoke all on function private.normalize_contact(text) from public;
revoke all on function private.is_count_map(jsonb) from public;
revoke all on function private.contact_hash(uuid, text) from public;
revoke all on function private.jsonb_has_contact(jsonb, text) from public;
revoke all on function private.erase_subjects(uuid, uuid[], uuid[], uuid[]) from public;
revoke all on function private.build_subject_export(uuid, uuid[], uuid[]) from public;
revoke all on function private.effective_retention(uuid) from public;
revoke all on function private.apply_retention(uuid, text, timestamptz) from public;
revoke all on function private.has_support_access(uuid) from public;
grant execute on function private.is_privacy_officer(uuid) to authenticated;

revoke all on function public.create_data_subject_request(uuid, text, text, uuid) from public, anon, authenticated, service_role;
revoke all on function public.verify_data_subject_request(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.reject_data_subject_request(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.data_subject_storage_objects(uuid) from public, anon, authenticated, service_role;
revoke all on function public.complete_data_subject_erasure(uuid) from public, anon, authenticated, service_role;
revoke all on function public.export_data_subject_request(uuid) from public, anon, authenticated, service_role;
revoke all on function public.create_data_subject_export_link(uuid, text, timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.revoke_data_subject_export_link(uuid) from public, anon, authenticated, service_role;
revoke all on function public.consume_data_subject_export_link(text) from public, anon, authenticated, service_role;
revoke all on function public.set_retention_policy(uuid, integer, integer, integer, integer, integer, integer) from public, anon, authenticated, service_role;
revoke all on function public.run_retention(text, timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.grant_support_access(uuid, uuid, text, integer) from public, anon, authenticated, service_role;
revoke all on function public.revoke_support_access(uuid) from public, anon, authenticated, service_role;
revoke all on function public.support_read_conversation(uuid, uuid) from public, anon, authenticated, service_role;

-- Signed-in officers act with their own session; the role check is inside.
grant execute on function public.create_data_subject_request(uuid, text, text, uuid) to authenticated;
grant execute on function public.verify_data_subject_request(uuid, text) to authenticated;
grant execute on function public.reject_data_subject_request(uuid, text) to authenticated;
grant execute on function public.data_subject_storage_objects(uuid) to authenticated;
grant execute on function public.complete_data_subject_erasure(uuid) to authenticated;
grant execute on function public.export_data_subject_request(uuid) to authenticated;
grant execute on function public.create_data_subject_export_link(uuid, text, timestamptz) to authenticated;
grant execute on function public.revoke_data_subject_export_link(uuid) to authenticated;
grant execute on function public.set_retention_policy(uuid, integer, integer, integer, integer, integer, integer) to authenticated;
grant execute on function public.grant_support_access(uuid, uuid, text, integer) to authenticated;
grant execute on function public.revoke_support_access(uuid) to authenticated;
grant execute on function public.support_read_conversation(uuid, uuid) to authenticated;
-- Server only: anonymous export download and the scheduled retention job.
grant execute on function public.consume_data_subject_export_link(text) to service_role;
grant execute on function public.run_retention(text, timestamptz) to service_role;
