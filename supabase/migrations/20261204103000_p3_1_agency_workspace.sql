-- P3.1: agency -> client organization -> site hierarchy, white-label assets,
-- immutable template clones, client approvals, and portfolio visibility.

create table public.agencies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.agency_memberships (
  agency_id uuid not null references public.agencies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'operator', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (agency_id, user_id)
);

create table public.agency_clients (
  agency_id uuid not null references public.agencies(id) on delete cascade,
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 2 and 120),
  status text not null default 'active' check (status in ('onboarding', 'active', 'paused')),
  created_at timestamptz not null default now(),
  primary key (agency_id, organization_id)
);

create table public.client_workspace_memberships (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('approver', 'read_only')),
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create table public.workspace_templates (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  current_version integer not null default 1 check (current_version > 0),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (agency_id, name)
);

create table public.workspace_template_versions (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.workspace_templates(id) on delete cascade,
  version integer not null check (version > 0),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (template_id, version)
);

create table public.site_template_clones (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null,
  source_template_id uuid not null references public.workspace_templates(id) on delete restrict,
  source_version integer not null check (source_version > 0),
  clone_version integer not null default 1 check (clone_version > 0),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  cloned_by uuid references public.profiles(id) on delete set null,
  cloned_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, site_id) references public.sites(organization_id, id) on delete cascade,
  unique (organization_id, site_id)
);

create table public.brand_kits (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete cascade,
  site_id uuid,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  tokens jsonb not null default '{}'::jsonb check (jsonb_typeof(tokens) = 'object'),
  logo_path text,
  icon_path text,
  version integer not null default 1 check (version > 0),
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, site_id) references public.sites(organization_id, id) on delete cascade,
  check (site_id is null or organization_id is not null)
);
create unique index brand_kits_scope_key on public.brand_kits(
  agency_id, coalesce(organization_id, '00000000-0000-0000-0000-000000000000'::uuid),
  coalesce(site_id, '00000000-0000-0000-0000-000000000000'::uuid)
);

create table public.client_approval_requests (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid,
  subject_type text not null check (subject_type in ('site', 'brand_kit', 'custom_domain', 'template_clone')),
  subject_id uuid not null,
  summary text not null check (char_length(btrim(summary)) between 2 and 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'changes_requested')),
  requested_by uuid not null references public.profiles(id) on delete restrict,
  decided_by uuid references public.profiles(id) on delete restrict,
  decision_note text check (decision_note is null or char_length(decision_note) <= 1000),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  foreign key (organization_id, site_id) references public.sites(organization_id, id) on delete cascade,
  check ((status = 'pending' and decided_by is null and decided_at is null)
    or (status <> 'pending' and decided_by is not null and decided_at is not null))
);

create index agency_memberships_user_idx on public.agency_memberships(user_id, agency_id);
create index agency_clients_organization_idx on public.agency_clients(organization_id, agency_id);
create index client_workspace_memberships_user_idx on public.client_workspace_memberships(user_id, organization_id);
create index site_template_clones_agency_idx on public.site_template_clones(agency_id, organization_id);
create index client_approval_requests_pending_idx on public.client_approval_requests(organization_id, requested_at desc) where status = 'pending';

create function private.has_agency_role(p_agency_id uuid, p_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.has_active_session()) and exists (
    select 1 from public.agency_memberships m
    where m.agency_id = p_agency_id and m.user_id = (select auth.uid()) and m.role = any(p_roles)
  );
$$;

create function private.has_client_workspace_role(p_organization_id uuid, p_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.has_active_session()) and exists (
    select 1 from public.client_workspace_memberships m
    where m.organization_id = p_organization_id and m.user_id = (select auth.uid()) and m.role = any(p_roles)
  );
$$;

create or replace function private.is_organization_member(p_organization_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.has_active_session()) and (
    exists (select 1 from public.memberships m where m.organization_id = p_organization_id and m.user_id = (select auth.uid()))
    or exists (select 1 from public.client_workspace_memberships m where m.organization_id = p_organization_id and m.user_id = (select auth.uid()))
    or exists (
      select 1 from public.agency_clients c join public.agency_memberships m on m.agency_id = c.agency_id
      where c.organization_id = p_organization_id and m.user_id = (select auth.uid())
    )
  );
$$;

create or replace function private.has_organization_role(p_organization_id uuid, p_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.has_active_session()) and (
    exists (select 1 from public.memberships m where m.organization_id = p_organization_id and m.user_id = (select auth.uid()) and m.role = any(p_roles))
    or ('viewer' = any(p_roles) and exists (
      select 1 from public.client_workspace_memberships m where m.organization_id = p_organization_id
        and m.user_id = (select auth.uid()) and m.role in ('approver', 'read_only')
    ))
    or exists (
      select 1 from public.agency_clients c join public.agency_memberships m on m.agency_id = c.agency_id
      where c.organization_id = p_organization_id and m.user_id = (select auth.uid()) and (
        (m.role = 'owner' and 'owner' = any(p_roles)) or
        (m.role = 'admin' and 'admin' = any(p_roles)) or
        (m.role = 'operator' and 'editor' = any(p_roles)) or
        (m.role = 'viewer' and 'viewer' = any(p_roles))
      )
    )
  );
$$;

create function private.can_manage_client(p_agency_id uuid, p_organization_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.agency_clients c where c.agency_id = p_agency_id and c.organization_id = p_organization_id)
    and (select private.has_agency_role(p_agency_id, array['owner','admin','operator']));
$$;

create function public.clone_workspace_template(
  p_template_id uuid, p_organization_id uuid, p_site_name text, p_public_name text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  template public.workspace_templates;
  version_row public.workspace_template_versions;
  client public.agency_clients;
  new_site_id uuid;
begin
  select * into template from public.workspace_templates where id = p_template_id;
  select * into client from public.agency_clients where organization_id = p_organization_id and agency_id = template.agency_id;
  if template.id is null or client.organization_id is null or not (select private.can_manage_client(template.agency_id, p_organization_id)) then
    raise exception 'template_clone_permission_denied' using errcode = '42501';
  end if;
  if char_length(btrim(p_site_name)) not between 2 and 120 or char_length(btrim(p_public_name)) not between 2 and 120 then
    raise exception 'template_clone_invalid' using errcode = '22023';
  end if;
  select * into version_row from public.workspace_template_versions
    where template_id = template.id and version = template.current_version;
  if version_row.id is null then raise exception 'template_version_missing' using errcode = 'P0002'; end if;
  insert into public.sites(organization_id, name, public_name, widget_title, default_locale)
  values (p_organization_id, btrim(p_site_name), btrim(p_public_name),
    coalesce(nullif(version_row.snapshot->>'widgetTitle',''), btrim(p_public_name)),
    coalesce(nullif(version_row.snapshot->>'locale',''), 'tr-TR')) returning id into new_site_id;
  insert into public.site_template_clones(
    agency_id, organization_id, site_id, source_template_id, source_version, snapshot, cloned_by
  ) values (template.agency_id, p_organization_id, new_site_id, template.id,
    template.current_version, version_row.snapshot, auth.uid());
  return new_site_id;
end;
$$;

create function public.upsert_brand_kit(
  p_agency_id uuid, p_organization_id uuid, p_site_id uuid, p_name text,
  p_tokens jsonb, p_logo_path text default null, p_icon_path text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare target_id uuid; expected_prefix text;
begin
  if p_organization_id is null then
    if not (select private.has_agency_role(p_agency_id, array['owner','admin'])) then raise exception 'brand_permission_denied' using errcode='42501'; end if;
    expected_prefix := 'agency/' || p_agency_id::text || '/';
  else
    if not (select private.can_manage_client(p_agency_id, p_organization_id)) and not (select private.has_organization_role(p_organization_id, array['owner','admin','editor'])) then
      raise exception 'brand_permission_denied' using errcode='42501';
    end if;
    if not exists (select 1 from public.agency_clients c where c.agency_id=p_agency_id and c.organization_id=p_organization_id) then raise exception 'brand_client_invalid' using errcode='23503'; end if;
    if p_site_id is not null and not exists (select 1 from public.sites s where s.organization_id=p_organization_id and s.id=p_site_id) then raise exception 'brand_site_invalid' using errcode='23503'; end if;
    expected_prefix := p_organization_id::text || '/' || coalesce(p_site_id::text, '_client') || '/';
  end if;
  if jsonb_typeof(p_tokens) <> 'object' or char_length(btrim(p_name)) not between 2 and 120
    or (p_logo_path is not null and p_logo_path not like expected_prefix || '%')
    or (p_icon_path is not null and p_icon_path not like expected_prefix || '%') then
    raise exception 'brand_kit_invalid' using errcode='22023';
  end if;
  insert into public.brand_kits(agency_id, organization_id, site_id, name, tokens, logo_path, icon_path, updated_by)
  values(p_agency_id,p_organization_id,p_site_id,btrim(p_name),p_tokens,p_logo_path,p_icon_path,auth.uid())
  on conflict (agency_id, coalesce(organization_id,'00000000-0000-0000-0000-000000000000'::uuid), coalesce(site_id,'00000000-0000-0000-0000-000000000000'::uuid))
  do update set name=excluded.name,tokens=excluded.tokens,logo_path=excluded.logo_path,icon_path=excluded.icon_path,
    version=public.brand_kits.version+1,updated_by=auth.uid(),updated_at=now()
  returning id into target_id;
  return target_id;
end;
$$;

create function public.resolve_brand_kit(p_organization_id uuid, p_site_id uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce((select jsonb_build_object('tokens',coalesce(a.tokens,'{}'::jsonb)||coalesce(c.tokens,'{}'::jsonb)||coalesce(s.tokens,'{}'::jsonb),
    'logoPath',coalesce(s.logo_path,c.logo_path,a.logo_path),'iconPath',coalesce(s.icon_path,c.icon_path,a.icon_path))
    from public.agency_clients ac
    left join public.brand_kits a on a.agency_id=ac.agency_id and a.organization_id is null
    left join public.brand_kits c on c.agency_id=ac.agency_id and c.organization_id=ac.organization_id and c.site_id is null
    left join public.brand_kits s on s.agency_id=ac.agency_id and s.organization_id=ac.organization_id and s.site_id=p_site_id
    where ac.organization_id=p_organization_id and (select private.is_organization_member(p_organization_id)) limit 1), '{}'::jsonb);
$$;

create function public.request_client_approval(p_organization_id uuid, p_site_id uuid, p_subject_type text, p_subject_id uuid, p_summary text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare client public.agency_clients; request_id uuid;
begin
  select * into client from public.agency_clients where organization_id=p_organization_id;
  if client.organization_id is null or not (select private.can_manage_client(client.agency_id,p_organization_id)) then raise exception 'approval_request_denied' using errcode='42501'; end if;
  insert into public.client_approval_requests(agency_id,organization_id,site_id,subject_type,subject_id,summary,requested_by)
  values(client.agency_id,p_organization_id,p_site_id,p_subject_type,p_subject_id,btrim(p_summary),auth.uid()) returning id into request_id;
  return request_id;
end;
$$;

create function public.decide_client_approval(p_request_id uuid, p_status text, p_note text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare target public.client_approval_requests;
begin
  select * into target from public.client_approval_requests where id=p_request_id for update;
  if target.id is null or p_status not in ('approved','changes_requested') or not (
    (select private.has_client_workspace_role(target.organization_id,array['approver']))
    or (select private.has_organization_role(target.organization_id,array['owner','admin']))
  ) then raise exception 'approval_decision_denied' using errcode='42501'; end if;
  update public.client_approval_requests set status=p_status,decision_note=nullif(btrim(p_note),''),decided_by=auth.uid(),decided_at=now() where id=p_request_id and status='pending';
  return found;
end;
$$;

create function public.get_agency_portfolio(p_agency_id uuid)
returns table(agency_id uuid, agency_name text, client_count bigint, site_count bigint, active_client_count bigint, pending_approval_count bigint)
language sql stable security invoker set search_path = '' as $$
  select a.id,a.name,count(distinct c.organization_id),count(distinct s.id),count(distinct c.organization_id) filter(where c.status='active'),count(distinct r.id) filter(where r.status='pending')
  from public.agencies a left join public.agency_clients c on c.agency_id=a.id left join public.sites s on s.organization_id=c.organization_id
  left join public.client_approval_requests r on r.agency_id=a.id
  where a.id=p_agency_id and (select private.has_agency_role(a.id,array['owner','admin','operator','viewer'])) group by a.id,a.name;
$$;

-- Backfill one isolated agency workspace per existing tenant. This preserves all
-- existing tenant boundaries while making current accounts immediately usable.
insert into public.agencies(id,name,slug)
select id,name,slug from public.organizations on conflict do nothing;
insert into public.agency_clients(agency_id,organization_id,display_name)
select id,id,public_name from public.organizations on conflict do nothing;
insert into public.agency_memberships(agency_id,user_id,role)
select organization_id,user_id,case role when 'owner' then 'owner' when 'admin' then 'admin' when 'editor' then 'operator' else 'viewer' end
from public.memberships where role in ('owner','admin','editor') on conflict do nothing;
insert into public.workspace_templates(agency_id,name,current_version,created_by)
select a.id,'Starter workspace',1,(select m.user_id from public.agency_memberships m where m.agency_id=a.id order by case m.role when 'owner' then 0 else 1 end limit 1)
from public.agencies a on conflict do nothing;
insert into public.workspace_template_versions(template_id,version,snapshot,created_by)
select t.id,1,'{"widgetTitle":"Cael AI Assistant","locale":"tr-TR","schemaVersion":1}'::jsonb,t.created_by from public.workspace_templates t
on conflict do nothing;

alter table public.agencies enable row level security;
alter table public.agency_memberships enable row level security;
alter table public.agency_clients enable row level security;
alter table public.client_workspace_memberships enable row level security;
alter table public.workspace_templates enable row level security;
alter table public.workspace_template_versions enable row level security;
alter table public.site_template_clones enable row level security;
alter table public.brand_kits enable row level security;
alter table public.client_approval_requests enable row level security;

create policy agencies_member_select on public.agencies for select to authenticated using ((select private.has_agency_role(id,array['owner','admin','operator','viewer'])));
create policy agency_memberships_member_select on public.agency_memberships for select to authenticated using ((select private.has_agency_role(agency_id,array['owner','admin','operator','viewer'])));
create policy agency_clients_member_select on public.agency_clients for select to authenticated using ((select private.has_agency_role(agency_id,array['owner','admin','operator','viewer'])) or (select private.is_organization_member(organization_id)));
create policy client_workspace_memberships_scope_select on public.client_workspace_memberships for select to authenticated using ((select private.is_organization_member(organization_id)));
create policy workspace_templates_member_select on public.workspace_templates for select to authenticated using ((select private.has_agency_role(agency_id,array['owner','admin','operator','viewer'])));
create policy workspace_template_versions_member_select on public.workspace_template_versions for select to authenticated using (exists(select 1 from public.workspace_templates t where t.id=template_id));
create policy site_template_clones_scope_select on public.site_template_clones for select to authenticated using ((select private.is_organization_member(organization_id)));
create policy brand_kits_scope_select on public.brand_kits for select to authenticated using ((organization_id is null and (select private.has_agency_role(agency_id,array['owner','admin','operator','viewer']))) or (organization_id is not null and (select private.is_organization_member(organization_id))));
create policy client_approval_requests_scope_select on public.client_approval_requests for select to authenticated using ((select private.is_organization_member(organization_id)));

revoke all on table public.agencies,public.agency_memberships,public.agency_clients,public.client_workspace_memberships,
  public.workspace_templates,public.workspace_template_versions,public.site_template_clones,public.brand_kits,public.client_approval_requests from public,anon,authenticated;
grant select on table public.agencies,public.agency_memberships,public.agency_clients,public.client_workspace_memberships,
  public.workspace_templates,public.workspace_template_versions,public.site_template_clones,public.brand_kits,public.client_approval_requests to authenticated;
grant all on table public.agencies,public.agency_memberships,public.agency_clients,public.client_workspace_memberships,
  public.workspace_templates,public.workspace_template_versions,public.site_template_clones,public.brand_kits,public.client_approval_requests to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('brand-assets','brand-assets',false,2097152,array['image/png','image/jpeg','image/webp','image/svg+xml']) on conflict(id) do nothing;
create policy brand_assets_member_select on storage.objects for select to authenticated using (
  bucket_id='brand-assets' and ((storage.foldername(name))[1]='agency' and (select private.has_agency_role(((storage.foldername(name))[2])::uuid,array['owner','admin','operator','viewer']))
    or (storage.foldername(name))[1]<>'agency' and (select private.is_organization_member(((storage.foldername(name))[1])::uuid)))
);
create policy brand_assets_editor_insert on storage.objects for insert to authenticated with check (
  bucket_id='brand-assets' and ((storage.foldername(name))[1]='agency' and (select private.has_agency_role(((storage.foldername(name))[2])::uuid,array['owner','admin']))
    or (storage.foldername(name))[1]<>'agency' and (select private.has_organization_role(((storage.foldername(name))[1])::uuid,array['owner','admin','editor'])))
);
create policy brand_assets_editor_update on storage.objects for update to authenticated using (
  bucket_id='brand-assets' and (storage.foldername(name))[1]<>'agency' and (select private.has_organization_role(((storage.foldername(name))[1])::uuid,array['owner','admin','editor']))
) with check (bucket_id='brand-assets');
create policy brand_assets_editor_delete on storage.objects for delete to authenticated using (
  bucket_id='brand-assets' and (storage.foldername(name))[1]<>'agency' and (select private.has_organization_role(((storage.foldername(name))[1])::uuid,array['owner','admin','editor']))
);

revoke all on function private.has_agency_role(uuid,text[]),private.has_client_workspace_role(uuid,text[]),private.can_manage_client(uuid,uuid),
  public.clone_workspace_template(uuid,uuid,text,text),public.upsert_brand_kit(uuid,uuid,uuid,text,jsonb,text,text),
  public.resolve_brand_kit(uuid,uuid),public.request_client_approval(uuid,uuid,text,uuid,text),public.decide_client_approval(uuid,text,text),
  public.get_agency_portfolio(uuid) from public,anon,authenticated,service_role;
grant execute on function private.has_agency_role(uuid,text[]),private.has_client_workspace_role(uuid,text[]),private.can_manage_client(uuid,uuid) to authenticated,service_role;
grant execute on function public.clone_workspace_template(uuid,uuid,text,text),public.upsert_brand_kit(uuid,uuid,uuid,text,jsonb,text,text),
  public.resolve_brand_kit(uuid,uuid),public.request_client_approval(uuid,uuid,text,uuid,text),public.decide_client_approval(uuid,text,text),
  public.get_agency_portfolio(uuid) to authenticated;
grant execute on function public.resolve_brand_kit(uuid,uuid),public.get_agency_portfolio(uuid) to service_role;

comment on table public.agency_clients is 'P3.1 hierarchy edge: one client organization belongs to one agency; organization remains the tenant boundary.';
comment on table public.site_template_clones is 'Immutable source snapshot plus independent clone_version; source template changes never mutate clones.';
comment on table public.brand_kits is 'Agency -> client -> site inheritance. Asset paths point to the private brand-assets bucket.';
