create table public.conversion_schemas (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  draft_version_id uuid,
  published_version_id uuid,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, name),
  unique (id, organization_id, site_id)
);

create table public.conversion_schema_versions (
  id uuid primary key default gen_random_uuid(),
  schema_id uuid not null references public.conversion_schemas(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  state text not null check (state in ('draft', 'published', 'archived')),
  contract_version integer not null default 1 check (contract_version = 1),
  definition jsonb not null check (jsonb_typeof(definition) = 'object'),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  unique (schema_id, version_number),
  unique (id, schema_id, organization_id, site_id)
);

alter table public.conversion_schemas
  add constraint conversion_schemas_draft_version_fkey
  foreign key (draft_version_id, id, organization_id, site_id)
  references public.conversion_schema_versions(id, schema_id, organization_id, site_id)
  deferrable initially deferred,
  add constraint conversion_schemas_published_version_fkey
  foreign key (published_version_id, id, organization_id, site_id)
  references public.conversion_schema_versions(id, schema_id, organization_id, site_id)
  deferrable initially deferred;

create table public.conversion_schema_events (
  id uuid primary key default gen_random_uuid(),
  schema_id uuid not null references public.conversion_schemas(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  action text not null check (action in ('draft_saved', 'published', 'rollback')),
  from_version_id uuid references public.conversion_schema_versions(id),
  to_version_id uuid not null references public.conversion_schema_versions(id),
  actor_user_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.conversion_sessions (
  id uuid primary key default gen_random_uuid(),
  schema_id uuid not null references public.conversion_schemas(id) on delete restrict,
  schema_version_id uuid not null references public.conversion_schema_versions(id) on delete restrict,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'submitted', 'expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id, site_id)
);

create index conversion_schemas_tenant_site_idx on public.conversion_schemas(organization_id, site_id);
create index conversion_schema_versions_schema_idx on public.conversion_schema_versions(schema_id, version_number desc);
create index conversion_schema_events_schema_idx on public.conversion_schema_events(schema_id, created_at desc);
create index conversion_sessions_schema_status_idx on public.conversion_sessions(schema_id, status);

alter table public.conversion_schemas enable row level security;
alter table public.conversion_schema_versions enable row level security;
alter table public.conversion_schema_events enable row level security;
alter table public.conversion_sessions enable row level security;

revoke all on public.conversion_schemas, public.conversion_schema_versions,
  public.conversion_schema_events, public.conversion_sessions from anon, authenticated;
grant select on public.conversion_schemas, public.conversion_schema_versions,
  public.conversion_schema_events to authenticated;

create policy conversion_schemas_member_select on public.conversion_schemas for select to authenticated
using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor', 'sales', 'viewer'])));
create policy conversion_schema_versions_member_select on public.conversion_schema_versions for select to authenticated
using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor', 'sales', 'viewer'])));
create policy conversion_schema_events_member_select on public.conversion_schema_events for select to authenticated
using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor', 'sales', 'viewer'])));

create function private.assert_conversion_definition(p_definition jsonb)
returns void language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(p_definition) <> 'object'
    or p_definition->>'contractVersion' <> '1'
    or jsonb_typeof(p_definition->'fields') <> 'array'
    or jsonb_array_length(p_definition->'fields') < 1
    or jsonb_typeof(p_definition->'steps') <> 'array'
    or jsonb_array_length(p_definition->'steps') < 1
    or jsonb_typeof(p_definition->'successAction') <> 'object'
  then raise exception 'invalid_conversion_schema' using errcode = '22023'; end if;
end;
$$;

revoke all on function private.assert_conversion_definition(jsonb) from public, anon, authenticated;

create function public.save_conversion_schema_draft(
  p_site_id uuid, p_schema_id uuid, p_expected_draft_id uuid,
  p_name text, p_definition jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target_schema public.conversion_schemas;
  target_site public.sites;
  new_version public.conversion_schema_versions;
  next_number integer;
begin
  perform private.assert_conversion_definition(p_definition);
  select * into target_site from public.sites where id = p_site_id and is_active;
  if target_site.id is null or not (select private.has_organization_role(target_site.organization_id, array['owner', 'admin', 'editor']))
    then raise exception 'permission_denied' using errcode = '42501'; end if;
  if p_schema_id is null then
    insert into public.conversion_schemas(organization_id, site_id, name, created_by)
    values (target_site.organization_id, target_site.id, trim(p_name), (select auth.uid())) returning * into target_schema;
  else
    select * into target_schema from public.conversion_schemas where id = p_schema_id and site_id = p_site_id for update;
    if target_schema.id is null then raise exception 'schema_not_found' using errcode = 'P0002'; end if;
    if target_schema.draft_version_id is distinct from p_expected_draft_id
      then raise exception 'draft_conflict' using errcode = '40001'; end if;
    update public.conversion_schemas set name = trim(p_name), updated_at = now() where id = target_schema.id;
  end if;
  select coalesce(max(version_number), 0) + 1 into next_number from public.conversion_schema_versions where schema_id = target_schema.id;
  update public.conversion_schema_versions set state = 'archived'
  where schema_id = target_schema.id and state = 'draft';
  insert into public.conversion_schema_versions(schema_id, organization_id, site_id, version_number, state, definition, created_by)
  values (target_schema.id, target_schema.organization_id, target_schema.site_id, next_number, 'draft', p_definition, (select auth.uid()))
  returning * into new_version;
  update public.conversion_schemas set draft_version_id = new_version.id, updated_at = now() where id = target_schema.id;
  insert into public.conversion_schema_events(schema_id, organization_id, site_id, action, from_version_id, to_version_id, actor_user_id)
  values (target_schema.id, target_schema.organization_id, target_schema.site_id, 'draft_saved', p_expected_draft_id, new_version.id, (select auth.uid()));
  return new_version.id;
end;
$$;

create function public.publish_conversion_schema_version(p_schema_id uuid, p_version_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target_schema public.conversion_schemas; target_version public.conversion_schema_versions; previous_id uuid;
begin
  select * into target_schema from public.conversion_schemas where id = p_schema_id for update;
  if target_schema.id is null or not (select private.has_organization_role(target_schema.organization_id, array['owner', 'admin', 'editor']))
    then raise exception 'permission_denied' using errcode = '42501'; end if;
  select * into target_version from public.conversion_schema_versions where id = p_version_id and schema_id = target_schema.id;
  if target_version.id is null or target_version.state <> 'draft' or target_schema.draft_version_id is distinct from p_version_id
    then raise exception 'publish_conflict' using errcode = '40001'; end if;
  previous_id := target_schema.published_version_id;
  update public.conversion_schema_versions set state = 'archived' where id = previous_id;
  update public.conversion_schema_versions set state = 'published', published_at = now() where id = target_version.id;
  update public.conversion_schemas set published_version_id = target_version.id, draft_version_id = null, updated_at = now() where id = target_schema.id;
  insert into public.conversion_schema_events(schema_id, organization_id, site_id, action, from_version_id, to_version_id, actor_user_id)
  values (target_schema.id, target_schema.organization_id, target_schema.site_id, 'published', previous_id, target_version.id, (select auth.uid()));
  return target_version.id;
end;
$$;

create function public.rollback_conversion_schema_version(p_schema_id uuid, p_version_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target_schema public.conversion_schemas; target_version public.conversion_schema_versions; previous_id uuid;
begin
  select * into target_schema from public.conversion_schemas where id = p_schema_id for update;
  if target_schema.id is null or not (select private.has_organization_role(target_schema.organization_id, array['owner', 'admin', 'editor']))
    then raise exception 'permission_denied' using errcode = '42501'; end if;
  select * into target_version from public.conversion_schema_versions where id = p_version_id and schema_id = target_schema.id;
  if target_version.id is null or target_version.state <> 'archived'
    then raise exception 'rollback_conflict' using errcode = '40001'; end if;
  previous_id := target_schema.published_version_id;
  update public.conversion_schema_versions set state = 'archived' where id = previous_id;
  update public.conversion_schema_versions set state = 'published', published_at = now() where id = target_version.id;
  update public.conversion_schemas set published_version_id = target_version.id, updated_at = now() where id = target_schema.id;
  insert into public.conversion_schema_events(schema_id, organization_id, site_id, action, from_version_id, to_version_id, actor_user_id)
  values (target_schema.id, target_schema.organization_id, target_schema.site_id, 'rollback', previous_id, target_version.id, (select auth.uid()));
  return target_version.id;
end;
$$;

create function public.open_conversion_session(p_schema_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target_schema public.conversion_schemas; new_id uuid;
begin
  select * into target_schema from public.conversion_schemas where id = p_schema_id;
  if target_schema.id is null or target_schema.published_version_id is null then raise exception 'schema_not_published' using errcode = 'P0002'; end if;
  insert into public.conversion_sessions(schema_id, schema_version_id, organization_id, site_id)
  values (target_schema.id, target_schema.published_version_id, target_schema.organization_id, target_schema.site_id)
  returning id into new_id;
  return new_id;
end;
$$;

revoke all on function public.save_conversion_schema_draft(uuid, uuid, uuid, text, jsonb) from public, anon;
revoke all on function public.publish_conversion_schema_version(uuid, uuid) from public, anon;
revoke all on function public.rollback_conversion_schema_version(uuid, uuid) from public, anon;
revoke all on function public.open_conversion_session(uuid) from public, anon, authenticated;
grant execute on function public.save_conversion_schema_draft(uuid, uuid, uuid, text, jsonb) to authenticated;
grant execute on function public.publish_conversion_schema_version(uuid, uuid) to authenticated;
grant execute on function public.rollback_conversion_schema_version(uuid, uuid) to authenticated;
grant execute on function public.open_conversion_session(uuid) to service_role;
