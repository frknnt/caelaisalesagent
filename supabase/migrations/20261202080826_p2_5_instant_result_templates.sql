create table public.result_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  template_key text not null check (template_key ~ '^[a-z0-9][a-z0-9_-]{1,63}$'),
  name text not null check (char_length(name) between 2 and 120),
  vertical text not null check (vertical in ('agency_consulting', 'b2b_manufacturer', 'education')),
  draft_version_id uuid,
  published_version_id uuid,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, template_key),
  unique (id, organization_id, site_id)
);

-- P2.4 reserved a bounded key before the template system existed. P2.5 uses
-- kebab-case built-in keys, so keep the same 64-char bound and admit `-`.
alter table public.widget_triggers
  drop constraint widget_triggers_result_template_key_check,
  add constraint widget_triggers_result_template_key_check
    check (result_template_key ~ '^[a-z][a-z0-9_-]{1,63}$');

create table public.result_template_versions (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.result_templates(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  state text not null check (state in ('draft', 'published', 'archived')),
  contract_version integer not null default 1 check (contract_version = 1),
  definition jsonb not null check (jsonb_typeof(definition) = 'object'),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  unique (template_id, version_number),
  unique (id, template_id, organization_id, site_id)
);

alter table public.result_templates
  add constraint result_templates_draft_version_fkey
  foreign key (draft_version_id, id, organization_id, site_id)
  references public.result_template_versions(id, template_id, organization_id, site_id)
  deferrable initially deferred,
  add constraint result_templates_published_version_fkey
  foreign key (published_version_id, id, organization_id, site_id)
  references public.result_template_versions(id, template_id, organization_id, site_id)
  deferrable initially deferred;

create table public.instant_results (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.conversion_sessions(id) on delete restrict,
  template_id uuid not null references public.result_templates(id) on delete restrict,
  template_version_id uuid not null references public.result_template_versions(id) on delete restrict,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  minimized_inputs jsonb not null check (jsonb_typeof(minimized_inputs) = 'object' and octet_length(minimized_inputs::text) <= 16384),
  deterministic_sections jsonb not null check (jsonb_typeof(deterministic_sections) = 'array' and octet_length(deterministic_sections::text) <= 65536),
  ai_narrative text not null check (char_length(ai_narrative) between 1 and 4000),
  assumptions jsonb not null check (jsonb_typeof(assumptions) = 'array'),
  sources jsonb not null check (jsonb_typeof(sources) = 'array'),
  disclaimer text not null check (char_length(disclaimer) between 1 and 2000),
  structure_hash text not null check (structure_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  unique (session_id, template_id),
  unique (id, organization_id, site_id),
  foreign key (session_id, organization_id, site_id)
    references public.conversion_sessions(id, organization_id, site_id),
  foreign key (template_id, organization_id, site_id)
    references public.result_templates(id, organization_id, site_id),
  foreign key (template_version_id, template_id, organization_id, site_id)
    references public.result_template_versions(id, template_id, organization_id, site_id)
);

create table public.instant_result_shares (
  id uuid primary key default gen_random_uuid(),
  result_id uuid not null references public.instant_results(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (result_id, organization_id, site_id)
    references public.instant_results(id, organization_id, site_id),
  check (expires_at > created_at)
);

create table public.instant_result_deliveries (
  id uuid primary key default gen_random_uuid(),
  result_id uuid not null references public.instant_results(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  channel text not null check (channel in ('download', 'share', 'email')),
  recipient_hash text check (recipient_hash is null or recipient_hash ~ '^[a-f0-9]{64}$'),
  consent_purpose text,
  consent_text_version text,
  consented_at timestamptz,
  consent_source text,
  status text not null default 'accepted' check (status in ('accepted', 'delivered', 'failed')),
  created_at timestamptz not null default now(),
  delivered_at timestamptz,
  foreign key (result_id, organization_id, site_id)
    references public.instant_results(id, organization_id, site_id),
  check (
    channel <> 'email'
    or (recipient_hash is not null and consent_purpose = 'requested_result_email'
      and consent_text_version is not null and consented_at is not null
      and consent_source in ('instant_result'))
  )
);

create index result_templates_tenant_site_idx on public.result_templates(organization_id, site_id);
create index result_template_versions_template_idx on public.result_template_versions(template_id, version_number desc);
create index instant_results_tenant_created_idx on public.instant_results(organization_id, site_id, created_at desc);
create index instant_result_shares_result_idx on public.instant_result_shares(result_id, expires_at desc);
create index instant_result_deliveries_result_idx on public.instant_result_deliveries(result_id, created_at desc);

alter table public.result_templates enable row level security;
alter table public.result_template_versions enable row level security;
alter table public.instant_results enable row level security;
alter table public.instant_result_shares enable row level security;
alter table public.instant_result_deliveries enable row level security;

revoke all on public.result_templates, public.result_template_versions,
  public.instant_results, public.instant_result_shares,
  public.instant_result_deliveries from public, anon, authenticated;
grant select on public.result_templates, public.result_template_versions,
  public.instant_results, public.instant_result_shares,
  public.instant_result_deliveries to authenticated;
grant all on public.result_templates, public.result_template_versions,
  public.instant_results, public.instant_result_shares,
  public.instant_result_deliveries to service_role;

create policy result_templates_member_select on public.result_templates for select to authenticated
using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor', 'sales', 'viewer'])));
create policy result_template_versions_member_select on public.result_template_versions for select to authenticated
using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor', 'sales', 'viewer'])));
create policy instant_results_member_select on public.instant_results for select to authenticated
using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor', 'sales', 'viewer'])));
create policy instant_result_shares_member_select on public.instant_result_shares for select to authenticated
using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor', 'sales', 'viewer'])));
create policy instant_result_deliveries_member_select on public.instant_result_deliveries for select to authenticated
using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor', 'sales', 'viewer'])));

create function private.assert_result_template_definition(p_definition jsonb)
returns void language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(p_definition) <> 'object'
    or p_definition->>'contractVersion' <> '1'
    or p_definition->>'vertical' not in ('agency_consulting', 'b2b_manufacturer', 'education')
    or jsonb_typeof(p_definition->'inputs') <> 'array'
    or jsonb_array_length(p_definition->'inputs') < 2
    or jsonb_typeof(p_definition->'sections') <> 'array'
    or jsonb_array_length(p_definition->'sections') < 2
    or char_length(coalesce(p_definition->>'disclaimer', '')) < 10
    or octet_length(p_definition::text) > 65536
  then raise exception 'invalid_result_template' using errcode = '22023'; end if;
end;
$$;
revoke all on function private.assert_result_template_definition(jsonb) from public, anon, authenticated;

create function public.save_result_template_draft(
  p_site_id uuid, p_template_id uuid, p_expected_draft_id uuid,
  p_template_key text, p_name text, p_vertical text, p_definition jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare target public.result_templates; target_site public.sites; new_version public.result_template_versions; next_number integer;
begin
  perform private.assert_result_template_definition(p_definition);
  if p_vertical is distinct from p_definition->>'vertical' then raise exception 'invalid_result_template' using errcode = '22023'; end if;
  select * into target_site from public.sites where id = p_site_id and is_active;
  if target_site.id is null or not (select private.has_organization_role(target_site.organization_id, array['owner', 'admin', 'editor']))
    then raise exception 'permission_denied' using errcode = '42501'; end if;
  if p_template_id is null then
    insert into public.result_templates(organization_id, site_id, template_key, name, vertical, created_by)
    values (target_site.organization_id, target_site.id, p_template_key, trim(p_name), p_vertical, (select auth.uid())) returning * into target;
  else
    select * into target from public.result_templates where id = p_template_id and site_id = p_site_id for update;
    if target.id is null then raise exception 'template_not_found' using errcode = 'P0002'; end if;
    if target.draft_version_id is distinct from p_expected_draft_id then raise exception 'draft_conflict' using errcode = '40001'; end if;
    update public.result_templates set template_key = p_template_key, name = trim(p_name), vertical = p_vertical, updated_at = now() where id = target.id;
  end if;
  select coalesce(max(version_number), 0) + 1 into next_number from public.result_template_versions where template_id = target.id;
  update public.result_template_versions set state = 'archived' where template_id = target.id and state = 'draft';
  insert into public.result_template_versions(template_id, organization_id, site_id, version_number, state, definition, created_by)
  values (target.id, target.organization_id, target.site_id, next_number, 'draft', p_definition, (select auth.uid())) returning * into new_version;
  update public.result_templates set draft_version_id = new_version.id, updated_at = now() where id = target.id;
  return new_version.id;
end;
$$;

create function public.publish_result_template_version(p_template_id uuid, p_version_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target public.result_templates; version public.result_template_versions; previous_id uuid;
begin
  select * into target from public.result_templates where id = p_template_id for update;
  if target.id is null or not (select private.has_organization_role(target.organization_id, array['owner', 'admin', 'editor']))
    then raise exception 'permission_denied' using errcode = '42501'; end if;
  select * into version from public.result_template_versions where id = p_version_id and template_id = target.id;
  if version.id is null or version.state <> 'draft' or target.draft_version_id is distinct from p_version_id
    then raise exception 'publish_conflict' using errcode = '40001'; end if;
  previous_id := target.published_version_id;
  update public.result_template_versions set state = 'archived' where id = previous_id;
  update public.result_template_versions set state = 'published', published_at = now() where id = version.id;
  update public.result_templates set published_version_id = version.id, draft_version_id = null, updated_at = now() where id = target.id;
  return version.id;
end;
$$;

create function public.create_instant_result(
  p_session_id uuid, p_template_key text, p_inputs jsonb, p_sections jsonb,
  p_narrative text, p_assumptions jsonb, p_sources jsonb,
  p_disclaimer text, p_structure_hash text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare target_session public.conversion_sessions; target_template public.result_templates; result_id uuid;
begin
  select * into target_session from public.conversion_sessions where id = p_session_id;
  if target_session.id is null or target_session.status not in ('open', 'submitted') then raise exception 'session_not_available' using errcode = 'P0002'; end if;
  select * into target_template from public.result_templates
    where site_id = target_session.site_id and template_key = p_template_key and published_version_id is not null;
  if target_template.id is null then raise exception 'template_not_published' using errcode = 'P0002'; end if;
  insert into public.instant_results(session_id, template_id, template_version_id, organization_id, site_id,
    minimized_inputs, deterministic_sections, ai_narrative, assumptions, sources, disclaimer, structure_hash)
  values (target_session.id, target_template.id, target_template.published_version_id,
    target_session.organization_id, target_session.site_id, p_inputs, p_sections, left(p_narrative, 4000),
    p_assumptions, p_sources, left(p_disclaimer, 2000), p_structure_hash)
  on conflict (session_id, template_id) do update set session_id = excluded.session_id
  returning id into result_id;
  return result_id;
end;
$$;

revoke all on function public.save_result_template_draft(uuid, uuid, uuid, text, text, text, jsonb) from public, anon;
revoke all on function public.publish_result_template_version(uuid, uuid) from public, anon;
revoke all on function public.create_instant_result(uuid, text, jsonb, jsonb, text, jsonb, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.save_result_template_draft(uuid, uuid, uuid, text, text, text, jsonb) to authenticated;
grant execute on function public.publish_result_template_version(uuid, uuid) to authenticated;
grant execute on function public.create_instant_result(uuid, text, jsonb, jsonb, text, jsonb, jsonb, text, text) to service_role;
