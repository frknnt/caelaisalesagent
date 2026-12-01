-- P2.3 shared state and progressive prefill.
-- A conversion session may be linked to the widget conversation it was opened
-- from. Every known field value lives in conversion_session_fields with its
-- source and confidence. Critical values (email, phone, date, budget) must be
-- explicitly confirmed by the visitor before a submission can store them.

alter table public.conversion_sessions
  add column conversation_id uuid references public.conversations(id) on delete set null;

create index conversion_sessions_conversation_idx
  on public.conversion_sessions(conversation_id, status)
  where conversation_id is not null;

create table public.conversion_session_fields (
  session_id uuid not null references public.conversion_sessions(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  field_id text not null check (field_id ~ '^[a-z][a-z0-9_]{1,49}$'),
  value jsonb not null check (octet_length(value::text) <= 4096),
  source text not null check (source in ('conversation_rule', 'conversation_model', 'visitor_form')),
  confidence numeric(3, 2) not null check (confidence >= 0 and confidence <= 1),
  status text not null check (status in ('suggested', 'provided', 'confirmed', 'rejected')),
  confirmed_at timestamptz,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (session_id, field_id),
  check ((status = 'confirmed') = (confirmed_at is not null))
);

create index conversion_session_fields_tenant_idx
  on public.conversion_session_fields(organization_id, site_id);

alter table public.conversion_session_fields enable row level security;
revoke all on public.conversion_session_fields from public, anon, authenticated;
grant select on public.conversion_session_fields to authenticated, service_role;

create policy conversion_session_fields_member_select
on public.conversion_session_fields for select to authenticated
using ((select private.has_organization_role(
  organization_id,
  array['owner', 'admin', 'editor', 'sales', 'viewer']
)));

-- Fields whose value must be confirmed by the visitor. Mirrors
-- lib/conversion-state/critical.ts.
create function private.conversion_critical_field_ids(p_definition jsonb)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(field->>'id'), array[]::text[])
  from jsonb_array_elements(coalesce(p_definition->'fields', '[]'::jsonb)) as field
  where field->>'type' in ('email', 'phone', 'date')
    or (field->>'type' = 'number'
      and ((field->>'id') ~* '(budget|butce|bütçe)'
        or coalesce(field->>'label', '') ~* '(budget|butce|bütçe)'));
$$;

revoke all on function private.conversion_critical_field_ids(jsonb) from public, anon, authenticated;

create function public.link_conversion_session_conversation(
  p_session_id uuid,
  p_conversation_id uuid
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.conversion_sessions;
  linked public.conversations;
begin
  select * into target from public.conversion_sessions where id = p_session_id for update;
  select * into linked from public.conversations where id = p_conversation_id;
  if target.id is null or linked.id is null or target.status <> 'open'
    or linked.organization_id <> target.organization_id
    or linked.site_id <> target.site_id
    or (target.conversation_id is not null and target.conversation_id <> linked.id)
  then
    raise exception 'conversion_link_denied' using errcode = '42501';
  end if;
  update public.conversion_sessions
  set conversation_id = linked.id, updated_at = now()
  where id = target.id;
  return target.id;
end;
$$;

-- Upserts already merged and validated field states. Never writes 'confirmed':
-- confirmation has its own function.
create function public.save_conversion_session_fields(
  p_session_id uuid,
  p_fields jsonb
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.conversion_sessions;
  definition jsonb;
  item jsonb;
  written integer := 0;
begin
  if jsonb_typeof(p_fields) <> 'array' or jsonb_array_length(p_fields) > 100 then
    raise exception 'invalid_conversion_fields' using errcode = '22023';
  end if;
  select * into target from public.conversion_sessions where id = p_session_id;
  if target.id is null or target.status <> 'open' then
    raise exception 'conversion_session_conflict' using errcode = '40001';
  end if;
  select v.definition into definition
  from public.conversion_schema_versions v where v.id = target.schema_version_id;
  for item in select * from jsonb_array_elements(p_fields) loop
    if item->>'status' not in ('suggested', 'provided', 'rejected')
      or not exists (
        select 1 from jsonb_array_elements(definition->'fields') f
        where f->>'id' = item->>'fieldId' and f->>'type' not in ('consent', 'file')
      )
    then
      raise exception 'invalid_conversion_fields' using errcode = '22023';
    end if;
    insert into public.conversion_session_fields(
      session_id, organization_id, site_id, field_id, value, source, confidence, status
    ) values (
      target.id, target.organization_id, target.site_id, item->>'fieldId',
      item->'value', item->>'source', (item->>'confidence')::numeric, item->>'status'
    )
    on conflict (session_id, field_id) do update
    set value = excluded.value, source = excluded.source,
        confidence = excluded.confidence, status = excluded.status,
        confirmed_at = null, updated_at = clock_timestamp();
    written := written + 1;
  end loop;
  return written;
end;
$$;

-- The visitor confirms the value they see. A changed value does not confirm.
create function public.confirm_conversion_session_field(
  p_session_id uuid,
  p_field_id text,
  p_value jsonb
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.conversion_sessions;
begin
  select * into target from public.conversion_sessions where id = p_session_id;
  if target.id is null or target.status <> 'open' then
    raise exception 'conversion_session_conflict' using errcode = '40001';
  end if;
  update public.conversion_session_fields
  set status = 'confirmed', confirmed_at = clock_timestamp(), updated_at = clock_timestamp()
  where session_id = target.id and field_id = p_field_id
    and value = p_value and status in ('provided', 'confirmed');
  return found;
end;
$$;

-- Same contract as P2.2, plus: every critical field present in the answers
-- must hold a confirmed field state with exactly the submitted value.
create or replace function public.complete_conversion_session(
  p_session_id uuid,
  p_answers jsonb,
  p_consents jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.conversion_sessions;
  definition jsonb;
  critical_id text;
begin
  if jsonb_typeof(p_answers) <> 'object'
    or jsonb_typeof(p_consents) <> 'array'
    or octet_length(p_answers::text) > 1048576
    or octet_length(p_consents::text) > 65536
  then
    raise exception 'invalid_conversion_submission' using errcode = '22023';
  end if;
  select * into target
  from public.conversion_sessions
  where id = p_session_id
  for update;
  if target.id is null or target.status <> 'open' or target.surface is null then
    raise exception 'conversion_session_conflict' using errcode = '40001';
  end if;
  select v.definition into definition
  from public.conversion_schema_versions v where v.id = target.schema_version_id;
  foreach critical_id in array private.conversion_critical_field_ids(definition) loop
    if p_answers ? critical_id and not exists (
      select 1 from public.conversion_session_fields f
      where f.session_id = target.id and f.field_id = critical_id
        and f.status = 'confirmed' and f.value = p_answers->critical_id
    ) then
      raise exception 'conversion_field_unconfirmed' using errcode = '23514',
        detail = critical_id;
    end if;
  end loop;
  update public.conversion_sessions
  set status = 'submitted', answers = p_answers, consent_receipts = p_consents,
      submitted_at = now(), updated_at = now()
  where id = target.id;
  insert into public.conversion_completion_events(
    session_id, schema_id, schema_version_id, organization_id, site_id, surface
  ) values (
    target.id, target.schema_id, target.schema_version_id,
    target.organization_id, target.site_id, target.surface
  );
  return target.id;
end;
$$;

revoke all on function public.link_conversion_session_conversation(uuid, uuid) from public, anon, authenticated;
revoke all on function public.save_conversion_session_fields(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.confirm_conversion_session_field(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.complete_conversion_session(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.link_conversion_session_conversation(uuid, uuid) to service_role;
grant execute on function public.save_conversion_session_fields(uuid, jsonb) to service_role;
grant execute on function public.confirm_conversion_session_field(uuid, text, jsonb) to service_role;
grant execute on function public.complete_conversion_session(uuid, jsonb, jsonb) to service_role;
