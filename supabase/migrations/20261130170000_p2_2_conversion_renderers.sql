alter table public.conversion_sessions
  add column surface text check (surface in ('chat', 'inline', 'modal', 'standalone')),
  add column answers jsonb,
  add column consent_receipts jsonb,
  add column submitted_at timestamptz,
  add constraint conversion_sessions_submission_shape check (
    (status <> 'submitted' and submitted_at is null and answers is null and consent_receipts is null)
    or
    (status = 'submitted' and submitted_at is not null and jsonb_typeof(answers) = 'object'
      and jsonb_typeof(consent_receipts) = 'array' and surface is not null)
  );

create table public.conversion_completion_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references public.conversion_sessions(id) on delete restrict,
  schema_id uuid not null references public.conversion_schemas(id) on delete restrict,
  schema_version_id uuid not null references public.conversion_schema_versions(id) on delete restrict,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  surface text not null check (surface in ('chat', 'inline', 'modal', 'standalone')),
  created_at timestamptz not null default now()
);

create index conversion_completion_events_tenant_surface_idx
  on public.conversion_completion_events(organization_id, site_id, surface, created_at desc);

alter table public.conversion_completion_events enable row level security;
revoke all on public.conversion_completion_events from public, anon, authenticated;
grant select on public.conversion_completion_events to authenticated;

create policy conversion_completion_events_member_select
on public.conversion_completion_events for select to authenticated
using ((select private.has_organization_role(
  organization_id,
  array['owner', 'admin', 'editor', 'sales', 'viewer']
)));

create function public.open_conversion_session_v2(
  p_schema_id uuid,
  p_expected_version_id uuid,
  p_surface text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_schema public.conversion_schemas;
  new_id uuid;
begin
  if p_surface not in ('chat', 'inline', 'modal', 'standalone') then
    raise exception 'invalid_conversion_surface' using errcode = '22023';
  end if;
  select cs.* into target_schema
  from public.conversion_schemas cs
  join public.sites s on s.id = cs.site_id and s.is_active
  where cs.id = p_schema_id;
  if target_schema.id is null
    or target_schema.published_version_id is null
    or target_schema.published_version_id is distinct from p_expected_version_id
  then
    raise exception 'schema_not_published' using errcode = 'P0002';
  end if;
  insert into public.conversion_sessions(
    schema_id, schema_version_id, organization_id, site_id, surface
  ) values (
    target_schema.id, target_schema.published_version_id,
    target_schema.organization_id, target_schema.site_id, p_surface
  ) returning id into new_id;
  return new_id;
end;
$$;

create function public.complete_conversion_session(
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

revoke all on function public.open_conversion_session_v2(uuid, uuid, text)
  from public, anon, authenticated;
revoke all on function public.complete_conversion_session(uuid, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.open_conversion_session_v2(uuid, uuid, text)
  to service_role;
grant execute on function public.complete_conversion_session(uuid, jsonb, jsonb)
  to service_role;

insert into storage.buckets(id, name, public, file_size_limit)
values ('conversion-uploads', 'conversion-uploads', false, 10000000)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;
