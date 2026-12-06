-- P5.3 Human-approved improvement and prompt-to-form.
-- AI (or the analytics bottleneck analysis) only produces a draft proposal.
-- A proposal is immutable content with a diff, risk flags, a quality evaluation
-- and (for analytics suggestions) evidence. Publishing is a separate, signed-in
-- human decision that reuses the conversion schema versioning RPCs, so every
-- change is a new schema version with a rollback path.

create table public.improvement_proposals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  origin text not null check (origin in ('prompt_to_form', 'analytics_suggestion')),
  status text not null default 'draft'
    check (status in ('draft', 'rejected', 'published', 'rolled_back')),
  title text not null check (char_length(title) between 2 and 160),
  prompt_text text check (prompt_text is null or char_length(prompt_text) between 10 and 2000),
  schema_id uuid references public.conversion_schemas(id) on delete cascade,
  schema_name text not null check (char_length(schema_name) between 2 and 120),
  base_version_id uuid references public.conversion_schema_versions(id),
  proposed_definition jsonb not null
    check (jsonb_typeof(proposed_definition) = 'object' and octet_length(proposed_definition::text) <= 65536),
  proposed_rubric jsonb
    check (proposed_rubric is null or (jsonb_typeof(proposed_rubric) = 'object' and octet_length(proposed_rubric::text) <= 16384)),
  proposed_result_template jsonb
    check (proposed_result_template is null or jsonb_typeof(proposed_result_template) = 'object'),
  diff jsonb not null check (jsonb_typeof(diff) = 'array' and octet_length(diff::text) <= 65536),
  risk_flags jsonb not null check (jsonb_typeof(risk_flags) = 'array'),
  quality jsonb not null check (jsonb_typeof(quality) = 'object'),
  evidence jsonb not null default '[]'::jsonb
    check (jsonb_typeof(evidence) = 'array' and octet_length(evidence::text) <= 16384),
  generator jsonb not null check (jsonb_typeof(generator) = 'object'),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  acknowledged_risks text[] not null default '{}',
  published_version_id uuid references public.conversion_schema_versions(id),
  previous_published_version_id uuid references public.conversion_schema_versions(id),
  rolled_back_by uuid references public.profiles(id),
  rolled_back_at timestamptz,
  unique (id, organization_id, site_id),
  check (origin <> 'prompt_to_form' or prompt_text is not null),
  check (origin <> 'analytics_suggestion' or (schema_id is not null and jsonb_array_length(evidence) > 0)),
  check (status <> 'published' or (published_version_id is not null and decided_by is not null))
);

create table public.improvement_proposal_events (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null,
  organization_id uuid not null,
  site_id uuid not null,
  action text not null check (action in ('drafted', 'rejected', 'published', 'rolled_back')),
  actor_user_id uuid not null references public.profiles(id),
  note text check (note is null or char_length(note) <= 500),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now(),
  foreign key (proposal_id, organization_id, site_id)
    references public.improvement_proposals(id, organization_id, site_id) on delete cascade
);

create index improvement_proposals_tenant_idx
  on public.improvement_proposals(organization_id, site_id, created_at desc);
create index improvement_proposals_schema_idx on public.improvement_proposals(schema_id);
create index improvement_proposals_site_idx on public.improvement_proposals(site_id);
create index improvement_proposals_created_by_idx on public.improvement_proposals(created_by);
create index improvement_proposals_decided_by_idx on public.improvement_proposals(decided_by);
create index improvement_proposals_rolled_back_by_idx on public.improvement_proposals(rolled_back_by);
create index improvement_proposals_base_version_idx on public.improvement_proposals(base_version_id);
create index improvement_proposals_published_version_idx on public.improvement_proposals(published_version_id);
create index improvement_proposals_previous_version_idx on public.improvement_proposals(previous_published_version_id);
create index improvement_proposal_events_timeline_idx
  on public.improvement_proposal_events(proposal_id, created_at);
create index improvement_proposal_events_tenant_idx
  on public.improvement_proposal_events(proposal_id, organization_id, site_id);
create index improvement_proposal_events_actor_idx on public.improvement_proposal_events(actor_user_id);

alter table public.improvement_proposals enable row level security;
alter table public.improvement_proposal_events enable row level security;

revoke all on public.improvement_proposals, public.improvement_proposal_events
  from public, anon, authenticated, service_role;
grant select on public.improvement_proposals, public.improvement_proposal_events
  to authenticated, service_role;

create policy improvement_proposals_member_select on public.improvement_proposals
  for select to authenticated
  using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor', 'sales', 'viewer'])));
create policy improvement_proposal_events_member_select on public.improvement_proposal_events
  for select to authenticated
  using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor', 'sales', 'viewer'])));

-- Content is immutable; only the decision columns move, along a fixed path. ---
create function private.guard_improvement_proposal()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (old.origin, old.organization_id, old.site_id, old.title, old.prompt_text,
      old.schema_name, old.base_version_id, old.proposed_definition,
      old.proposed_rubric, old.proposed_result_template, old.diff,
      old.risk_flags, old.quality, old.evidence, old.generator,
      old.content_hash, old.created_by, old.created_at)
    is distinct from
     (new.origin, new.organization_id, new.site_id, new.title, new.prompt_text,
      new.schema_name, new.base_version_id, new.proposed_definition,
      new.proposed_rubric, new.proposed_result_template, new.diff,
      new.risk_flags, new.quality, new.evidence, new.generator,
      new.content_hash, new.created_by, new.created_at)
    or (old.schema_id is not null and new.schema_id is distinct from old.schema_id)
  then raise exception 'improvement_proposal_immutable' using errcode = '55000'; end if;
  if new.status is distinct from old.status and not (
    (old.status = 'draft' and new.status in ('rejected', 'published'))
    or (old.status = 'published' and new.status = 'rolled_back'))
  then raise exception 'improvement_transition_invalid' using errcode = '55000'; end if;
  return new;
end;
$$;
create trigger improvement_proposals_guard before update on public.improvement_proposals
  for each row execute function private.guard_improvement_proposal();

create function private.guard_improvement_event()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'improvement_events_append_only' using errcode = '55000';
end;
$$;
create trigger improvement_proposal_events_append_only before update on public.improvement_proposal_events
  for each row execute function private.guard_improvement_event();

-- Authoritative risk codes. The TypeScript preview mirrors these rules
-- (lib/improvements/risk.ts) but the database does not trust the caller. -----
create function private.improvement_risk_codes(p_base jsonb, p_next jsonb)
returns text[] language sql immutable set search_path = '' as $$
  with base_fields as (
    select coalesce(p_base->'fields', '[]'::jsonb) as fields
  ),
  changed as (
    select field from jsonb_array_elements(p_next->'fields') as field, base_fields
    where not (base_fields.fields @> jsonb_build_array(field))
  ),
  consent_signature as (
    select
      (select coalesce(jsonb_agg(jsonb_build_object('id', f->>'id', 'required', f->'required', 'consent', f->'consent') order by f->>'id'), '[]'::jsonb)
         from jsonb_array_elements(coalesce(p_base->'fields', '[]'::jsonb)) f where f->>'type' = 'consent') as before,
      (select coalesce(jsonb_agg(jsonb_build_object('id', f->>'id', 'required', f->'required', 'consent', f->'consent') order by f->>'id'), '[]'::jsonb)
         from jsonb_array_elements(coalesce(p_next->'fields', '[]'::jsonb)) f where f->>'type' = 'consent') as after
  )
  select coalesce(array_agg(code order by code), '{}') from (
    select 'consent_changed' as code from consent_signature where before is distinct from after
    union
    select 'sensitive_field' from changed
    where (coalesce(field->>'id', '') || ' ' || coalesce(field->>'label', '')) ~*
      'tc[ _-]?kimlik|kimlik[ _-]?no|national[ _-]?id|ssn|passport|pasaport|health|saglik|sağlık|diagnos|teshis|teşhis|religio|inanc|inanç|ethnic|etnik|political|siyasi|sexual|cinsel|criminal|sabika|sabıka|biometric|biyometrik|iban|credit[ _-]?card|kredi[ _-]?kart|card[ _-]?number|password|sifre|şifre'
    union
    select 'file_upload' from changed where field->>'type' = 'file'
    union
    select 'redirect_changed'
    where p_next->'successAction'->>'type' = 'redirect'
      and (p_base is null or (p_base->'successAction') is distinct from (p_next->'successAction'))
  ) codes;
$$;

create function private.improvement_risk_severity(p_code text)
returns text language sql immutable set search_path = '' as $$
  select case p_code
    when 'consent_changed' then 'high'
    when 'sensitive_field' then 'high'
    when 'file_upload' then 'medium'
    when 'redirect_changed' then 'medium'
    else null end;
$$;

-- Merges caller flags with the authoritative ones: a caller can add detail and
-- extra low-impact flags, never remove or downgrade a database risk. ----------
create function private.merge_improvement_risks(p_client jsonb, p_codes text[])
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  merged jsonb := '[]'::jsonb;
  flag jsonb;
  code text;
  supplied jsonb;
begin
  if jsonb_typeof(p_client) <> 'array' or jsonb_array_length(p_client) > 30 then
    raise exception 'improvement_risk_invalid' using errcode = '22023'; end if;
  for flag in select value from jsonb_array_elements(p_client) loop
    if jsonb_typeof(flag) <> 'object'
      or coalesce(flag->>'code', '') !~ '^[a-z][a-z_]{1,39}$'
      or coalesce(flag->>'severity', '') not in ('low', 'medium', 'high')
      or char_length(coalesce(flag->>'message', '')) not between 1 and 300
    then raise exception 'improvement_risk_invalid' using errcode = '22023'; end if;
    if not ((flag->>'code') = any (p_codes)) then merged := merged || jsonb_build_array(flag); end if;
  end loop;
  foreach code in array p_codes loop
    select value into supplied from jsonb_array_elements(p_client) where value->>'code' = code limit 1;
    merged := merged || jsonb_build_array(
      coalesce(supplied, jsonb_build_object('code', code, 'message', 'Detected by the database risk check.'))
      || jsonb_build_object('severity', private.improvement_risk_severity(code), 'authoritative', true));
  end loop;
  return merged;
end;
$$;

create function private.assert_improvement_rubric(p_rubric jsonb)
returns void language plpgsql immutable set search_path = '' as $$
declare criterion jsonb;
begin
  if p_rubric is null then return; end if;
  if jsonb_typeof(p_rubric->'criteria') <> 'array'
    or jsonb_array_length(p_rubric->'criteria') not between 1 and 5
    or jsonb_typeof(p_rubric->'thresholds') <> 'object'
    or (p_rubric->'thresholds'->>'qualified') !~ '^\d{1,3}$'
    or (p_rubric->'thresholds'->>'promising') !~ '^\d{1,3}$'
    or (p_rubric->'thresholds'->>'qualified')::int > 100
    or (p_rubric->'thresholds'->>'promising')::int >= (p_rubric->'thresholds'->>'qualified')::int
  then raise exception 'improvement_rubric_invalid' using errcode = '22023'; end if;
  for criterion in select value from jsonb_array_elements(p_rubric->'criteria') loop
    if coalesce(criterion->>'key', '') not in ('need', 'budget', 'timeline', 'authority', 'engagement')
      or coalesce(criterion->>'weight', '') !~ '^\d{1,3}$'
      or jsonb_typeof(criterion->'fields') <> 'array'
      or jsonb_typeof(criterion->'required') <> 'boolean'
    then raise exception 'improvement_rubric_invalid' using errcode = '22023'; end if;
  end loop;
end;
$$;

create function private.require_improvement_actor(p_organization_id uuid, p_roles text[])
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null
    or not (select private.has_organization_role(p_organization_id, p_roles))
  then raise exception 'improvement_permission_denied' using errcode = '42501'; end if;
  return (select auth.uid());
end;
$$;

revoke all on function private.guard_improvement_proposal() from public, anon, authenticated, service_role;
revoke all on function private.guard_improvement_event() from public, anon, authenticated, service_role;
revoke all on function private.improvement_risk_codes(jsonb, jsonb) from public, anon, authenticated, service_role;
revoke all on function private.improvement_risk_severity(text) from public, anon, authenticated, service_role;
revoke all on function private.merge_improvement_risks(jsonb, text[]) from public, anon, authenticated, service_role;
revoke all on function private.assert_improvement_rubric(jsonb) from public, anon, authenticated, service_role;
revoke all on function private.require_improvement_actor(uuid, text[]) from public, anon, authenticated, service_role;

-- Draft: stored only, never applied. ---------------------------------------
create function public.create_improvement_proposal(
  p_site_id uuid,
  p_origin text,
  p_title text,
  p_prompt_text text,
  p_schema_id uuid,
  p_schema_name text,
  p_proposed_definition jsonb,
  p_proposed_rubric jsonb,
  p_proposed_result_template jsonb,
  p_diff jsonb,
  p_risk_flags jsonb,
  p_quality jsonb,
  p_evidence jsonb,
  p_generator jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target_site public.sites;
  target_schema public.conversion_schemas;
  base_definition jsonb;
  actor uuid;
  new_id uuid;
  item jsonb;
begin
  select * into target_site from public.sites where id = p_site_id and is_active;
  if target_site.id is null then raise exception 'improvement_permission_denied' using errcode = '42501'; end if;
  actor := private.require_improvement_actor(target_site.organization_id, array['owner', 'admin', 'editor']);
  perform private.assert_conversion_definition(p_proposed_definition);
  perform private.assert_improvement_rubric(p_proposed_rubric);
  if p_proposed_result_template is not null then
    perform private.assert_result_template_definition(p_proposed_result_template);
  end if;
  if jsonb_typeof(p_quality) <> 'object'
    or coalesce(p_quality->>'score', '') !~ '^\d{1,3}$'
    or (p_quality->>'score')::int > 100
    or jsonb_typeof(p_quality->'passed') <> 'boolean'
    or jsonb_typeof(p_quality->'checks') <> 'array'
  then raise exception 'improvement_quality_invalid' using errcode = '22023'; end if;
  if jsonb_typeof(p_generator) <> 'object' or jsonb_typeof(p_generator->'simulated') <> 'boolean'
  then raise exception 'improvement_generator_invalid' using errcode = '22023'; end if;
  if p_origin = 'analytics_suggestion' then
    if jsonb_typeof(p_evidence) <> 'array' or jsonb_array_length(p_evidence) = 0 then
      raise exception 'improvement_evidence_required' using errcode = '22023'; end if;
    for item in select value from jsonb_array_elements(p_evidence) loop
      if coalesce(item->>'metric', '') !~ '^[a-z][a-z_]{1,39}$'
        or coalesce(item->>'sampleSize', '') !~ '^\d{1,9}$'
        or (item->>'sampleSize')::int < 1
        or char_length(coalesce(item->>'window', '')) not between 3 and 80
      then raise exception 'improvement_evidence_required' using errcode = '22023'; end if;
    end loop;
  end if;
  if p_schema_id is not null then
    select * into target_schema from public.conversion_schemas
    where id = p_schema_id and site_id = target_site.id;
    if target_schema.id is null then raise exception 'improvement_schema_not_found' using errcode = 'P0002'; end if;
    select definition into base_definition from public.conversion_schema_versions
    where id = target_schema.published_version_id;
  end if;

  insert into public.improvement_proposals(
    organization_id, site_id, origin, title, prompt_text, schema_id, schema_name,
    base_version_id, proposed_definition, proposed_rubric, proposed_result_template,
    diff, risk_flags, quality, evidence, generator, content_hash, created_by)
  values (
    target_site.organization_id, target_site.id, p_origin, trim(p_title), nullif(trim(p_prompt_text), ''),
    target_schema.id, coalesce(target_schema.name, trim(p_schema_name)), target_schema.published_version_id,
    p_proposed_definition, p_proposed_rubric, p_proposed_result_template, coalesce(p_diff, '[]'::jsonb),
    private.merge_improvement_risks(coalesce(p_risk_flags, '[]'::jsonb),
      private.improvement_risk_codes(base_definition, p_proposed_definition)),
    p_quality, coalesce(p_evidence, '[]'::jsonb), p_generator,
    encode(sha256(convert_to(
      p_proposed_definition::text || coalesce(p_proposed_rubric::text, '') || coalesce(p_proposed_result_template::text, ''),
      'utf8')), 'hex'),
    actor)
  returning id into new_id;
  insert into public.improvement_proposal_events(proposal_id, organization_id, site_id, action, actor_user_id, details)
  values (new_id, target_site.organization_id, target_site.id, 'drafted', actor,
    jsonb_build_object('origin', p_origin, 'simulated', p_generator->'simulated'));
  return new_id;
end;
$$;

create function public.reject_improvement_proposal(p_proposal_id uuid, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare target public.improvement_proposals; actor uuid;
begin
  select * into target from public.improvement_proposals where id = p_proposal_id for update;
  if target.id is null then raise exception 'improvement_permission_denied' using errcode = '42501'; end if;
  actor := private.require_improvement_actor(target.organization_id, array['owner', 'admin', 'editor']);
  if target.status <> 'draft' then raise exception 'improvement_transition_invalid' using errcode = '55000'; end if;
  update public.improvement_proposals
  set status = 'rejected', decided_by = actor, decided_at = now(), decision_note = nullif(trim(p_note), '')
  where id = target.id;
  insert into public.improvement_proposal_events(proposal_id, organization_id, site_id, action, actor_user_id, note)
  values (target.id, target.organization_id, target.site_id, 'rejected', actor, nullif(trim(p_note), ''));
end;
$$;

-- Publish: the only path from a proposal to production. --------------------
create function public.publish_improvement_proposal(
  p_proposal_id uuid, p_acknowledged_risks text[], p_note text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target public.improvement_proposals;
  target_schema public.conversion_schemas;
  actor uuid;
  risk_codes text[];
  new_version_id uuid;
  target_schema_id uuid;
begin
  select * into target from public.improvement_proposals where id = p_proposal_id for update;
  if target.id is null then raise exception 'improvement_permission_denied' using errcode = '42501'; end if;
  actor := private.require_improvement_actor(target.organization_id, array['owner', 'admin', 'editor']);
  if target.status <> 'draft' then raise exception 'improvement_transition_invalid' using errcode = '55000'; end if;
  if char_length(trim(coalesce(p_note, ''))) < 5 then
    raise exception 'improvement_note_required' using errcode = '22023'; end if;
  if (target.quality->>'passed') is distinct from 'true' then
    raise exception 'improvement_quality_failed' using errcode = '55000'; end if;
  select coalesce(array_agg(value->>'code'), '{}') into risk_codes
  from jsonb_array_elements(target.risk_flags);
  if exists (select 1 from jsonb_array_elements(target.risk_flags) where value->>'severity' = 'high')
    and not (select private.has_organization_role(target.organization_id, array['owner', 'admin']))
  then raise exception 'improvement_high_risk_requires_admin' using errcode = '42501'; end if;
  if not (risk_codes <@ coalesce(p_acknowledged_risks, '{}')) then
    raise exception 'improvement_risk_unacknowledged' using errcode = '22023'; end if;

  if target.schema_id is not null then
    select * into target_schema from public.conversion_schemas where id = target.schema_id for update;
    if target_schema.published_version_id is distinct from target.base_version_id then
      raise exception 'improvement_proposal_stale' using errcode = '40001'; end if;
    if target_schema.draft_version_id is not null then
      raise exception 'improvement_draft_in_progress' using errcode = '40001'; end if;
    new_version_id := public.save_conversion_schema_draft(
      target.site_id, target.schema_id, null, target_schema.name, target.proposed_definition);
    target_schema_id := target.schema_id;
  else
    new_version_id := public.save_conversion_schema_draft(
      target.site_id, null, null, target.schema_name, target.proposed_definition);
    select v.schema_id into target_schema_id from public.conversion_schema_versions v where v.id = new_version_id;
  end if;
  perform public.publish_conversion_schema_version(target_schema_id, new_version_id);

  update public.improvement_proposals
  set status = 'published', schema_id = target_schema_id,
      published_version_id = new_version_id, previous_published_version_id = target.base_version_id,
      decided_by = actor, decided_at = now(), decision_note = trim(p_note),
      acknowledged_risks = coalesce(p_acknowledged_risks, '{}')
  where id = target.id;
  insert into public.improvement_proposal_events(proposal_id, organization_id, site_id, action, actor_user_id, note, details)
  values (target.id, target.organization_id, target.site_id, 'published', actor, trim(p_note),
    jsonb_build_object('schema_id', target_schema_id, 'from_version_id', target.base_version_id,
      'to_version_id', new_version_id, 'acknowledged_risks', to_jsonb(coalesce(p_acknowledged_risks, '{}'))));
  return new_version_id;
end;
$$;

create function public.rollback_improvement_proposal(p_proposal_id uuid, p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target public.improvement_proposals;
  target_schema public.conversion_schemas;
  actor uuid;
begin
  select * into target from public.improvement_proposals where id = p_proposal_id for update;
  if target.id is null then raise exception 'improvement_permission_denied' using errcode = '42501'; end if;
  actor := private.require_improvement_actor(target.organization_id, array['owner', 'admin', 'editor']);
  if target.status <> 'published' then raise exception 'improvement_transition_invalid' using errcode = '55000'; end if;
  if char_length(trim(coalesce(p_note, ''))) < 5 then
    raise exception 'improvement_note_required' using errcode = '22023'; end if;
  if target.previous_published_version_id is null then
    raise exception 'improvement_rollback_unavailable' using errcode = '55000'; end if;
  select * into target_schema from public.conversion_schemas where id = target.schema_id for update;
  if target_schema.published_version_id is distinct from target.published_version_id then
    raise exception 'improvement_proposal_stale' using errcode = '40001'; end if;
  perform public.rollback_conversion_schema_version(target.schema_id, target.previous_published_version_id);
  update public.improvement_proposals
  set status = 'rolled_back', rolled_back_by = actor, rolled_back_at = now()
  where id = target.id;
  insert into public.improvement_proposal_events(proposal_id, organization_id, site_id, action, actor_user_id, note, details)
  values (target.id, target.organization_id, target.site_id, 'rolled_back', actor, trim(p_note),
    jsonb_build_object('from_version_id', target.published_version_id,
      'to_version_id', target.previous_published_version_id));
  return target.previous_published_version_id;
end;
$$;

revoke all on function public.create_improvement_proposal(uuid, text, text, text, uuid, text, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb)
  from public, anon, authenticated, service_role;
revoke all on function public.reject_improvement_proposal(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.publish_improvement_proposal(uuid, text[], text) from public, anon, authenticated, service_role;
revoke all on function public.rollback_improvement_proposal(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.create_improvement_proposal(uuid, text, text, text, uuid, text, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb)
  to authenticated;
grant execute on function public.reject_improvement_proposal(uuid, text) to authenticated;
grant execute on function public.publish_improvement_proposal(uuid, text[], text) to authenticated;
grant execute on function public.rollback_improvement_proposal(uuid, text) to authenticated;
