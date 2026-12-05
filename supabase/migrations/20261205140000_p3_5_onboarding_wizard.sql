-- P3.5: onboarding wizard. A run binds one new site to one vertical template
-- pack and walks site -> knowledge -> agent -> schema -> result -> route ->
-- test -> publish. Step completion is computed from authoritative rows; the
-- publish RPC re-checks every step so no critical step can be skipped. Every
-- preview made in the test step is stored as immutable evidence.

create table public.onboarding_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null unique references public.sites(id) on delete cascade,
  template_key text not null
    check (template_key in ('agency_consulting', 'b2b_manufacturer', 'education', 'b2b_saas')),
  status text not null default 'in_progress' check (status in ('in_progress', 'published')),
  published_agent_version_id uuid references public.agent_versions(id) on delete set null,
  published_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint onboarding_runs_published_shape check (
    (status = 'published') = (published_at is not null)
  )
);

create index onboarding_runs_organization_idx on public.onboarding_runs(organization_id, created_at desc);

create table public.onboarding_preview_evidence (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.onboarding_runs(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  agent_version_id uuid not null references public.agent_versions(id) on delete cascade,
  prompt text not null check (char_length(btrim(prompt)) between 1 and 1000),
  reply text not null check (char_length(reply) between 1 and 4000),
  handoff_offered boolean not null,
  ai_disclosed boolean not null,
  passed boolean not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint onboarding_preview_pass_rule check (not passed or ai_disclosed)
);

create index onboarding_preview_evidence_run_idx
  on public.onboarding_preview_evidence(run_id, agent_version_id, created_at desc);
create index onboarding_preview_evidence_site_idx on public.onboarding_preview_evidence(site_id);
create index onboarding_preview_evidence_org_idx on public.onboarding_preview_evidence(organization_id);
create index onboarding_preview_evidence_version_idx on public.onboarding_preview_evidence(agent_version_id);
create index onboarding_runs_published_version_idx on public.onboarding_runs(published_agent_version_id);
create index onboarding_runs_created_by_idx on public.onboarding_runs(created_by);
create index onboarding_preview_evidence_created_by_idx on public.onboarding_preview_evidence(created_by);

alter table public.onboarding_runs enable row level security;
alter table public.onboarding_preview_evidence enable row level security;

create policy onboarding_runs_member_read on public.onboarding_runs
  for select to authenticated
  using ((select private.is_organization_member(organization_id)));
create policy onboarding_preview_member_read on public.onboarding_preview_evidence
  for select to authenticated
  using ((select private.is_organization_member(organization_id)));

revoke all on public.onboarding_runs, public.onboarding_preview_evidence from public, anon, authenticated, service_role;
grant select on public.onboarding_runs, public.onboarding_preview_evidence to authenticated;
grant select on public.onboarding_runs, public.onboarding_preview_evidence to service_role;

-- Evidence is append-only, even for the service role.
create function private.reject_onboarding_evidence_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'onboarding_evidence_immutable' using errcode = '55000';
end;
$$;
create trigger onboarding_preview_evidence_immutable
  before update or delete on public.onboarding_preview_evidence
  for each row when (pg_trigger_depth() = 0)
  execute function private.reject_onboarding_evidence_change();

-- Authoritative step status. Internal: callers check membership first.
create function private.onboarding_steps(p_site_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with run as (
    select r.* from public.onboarding_runs r where r.site_id = p_site_id
  ), agent as (
    select a.* from public.agents a where a.site_id = p_site_id
  ), current_version as (
    select coalesce(a.draft_version_id, a.published_version_id) as id,
      a.draft_version_id from agent a
  )
  select jsonb_build_object(
    'site', exists (
        select 1 from public.domains d where d.site_id = p_site_id
          and (d.expires_at is null or d.expires_at > now()))
      and exists (
        select 1 from public.site_keys k where k.site_id = p_site_id
          and k.revoked_at is null and (k.expires_at is null or k.expires_at > now())),
    'knowledge', exists (
      select 1 from public.knowledge_sources s
      where s.site_id = p_site_id and s.publication_status = 'approved'),
    'agent', exists (
      select 1 from current_version v
      join public.agent_version_sources vs on vs.version_id = v.id
      join public.knowledge_sources s on s.id = vs.source_id and s.publication_status = 'approved'),
    'schema', exists (
      select 1 from public.conversion_schemas c
      where c.site_id = p_site_id and c.published_version_id is not null),
    'result', exists (
      select 1 from public.result_templates t
      where t.site_id = p_site_id and t.published_version_id is not null),
    'route', exists (
        select 1 from public.qualification_rubrics q where q.site_id = p_site_id)
      and exists (
        select 1 from public.sites s where s.id = p_site_id and s.handoff_url is not null),
    'test', exists (
      select 1 from run join current_version v on true
      join public.onboarding_preview_evidence e
        on e.run_id = run.id and e.agent_version_id = v.id and e.passed),
    'publish', exists (select 1 from run where run.status = 'published')
  );
$$;

create function public.onboarding_status(p_site_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare target_org uuid;
begin
  select s.organization_id into target_org from public.sites s where s.id = p_site_id;
  if target_org is null or not (select private.is_organization_member(target_org)) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  return private.onboarding_steps(p_site_id);
end;
$$;

create function public.start_onboarding(
  p_organization_id uuid, p_site_name text, p_public_name text,
  p_template_key text, p_locale text default 'tr-TR'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare new_site_id uuid;
begin
  if not (select private.has_organization_role(p_organization_id, array['owner', 'admin'])) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_site_name, ''))) not between 2 and 120
    or char_length(btrim(coalesce(p_public_name, ''))) not between 2 and 120
    or p_template_key not in ('agency_consulting', 'b2b_manufacturer', 'education', 'b2b_saas')
    or p_locale not in ('tr-TR', 'en-US') then
    raise exception 'onboarding_invalid' using errcode = '22023';
  end if;
  insert into public.sites(organization_id, name, public_name, widget_title, default_locale)
  values (p_organization_id, btrim(p_site_name), btrim(p_public_name), btrim(p_public_name), p_locale)
  returning id into new_site_id;
  insert into public.onboarding_runs(organization_id, site_id, template_key, created_by)
  values (p_organization_id, new_site_id, p_template_key, (select auth.uid()));
  return new_site_id;
end;
$$;

-- Route step: a human handoff destination plus the deterministic P2.6 rubric.
create function public.configure_onboarding_route(p_site_id uuid, p_handoff_url text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare target public.sites;
begin
  select * into target from public.sites where id = p_site_id for update;
  if target.id is null or not (select private.has_organization_role(
    target.organization_id, array['owner', 'admin', 'editor'])) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  if p_handoff_url is null or p_handoff_url !~ '^https://[^\s/@]+(/[^\s]*)?$'
    or char_length(p_handoff_url) > 2048 then
    raise exception 'onboarding_route_invalid' using errcode = '22023';
  end if;
  update public.sites set handoff_url = p_handoff_url, updated_at = now() where id = target.id;
  perform public.ensure_default_qualification_rubric(target.organization_id, target.id);
  return private.onboarding_steps(target.id);
end;
$$;

-- Called by the server after it ran the sandbox preview; never by a browser,
-- so a client cannot forge passing evidence.
create function public.record_onboarding_preview(
  p_site_id uuid, p_actor_user_id uuid, p_agent_version_id uuid,
  p_prompt text, p_reply text, p_handoff_offered boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target_run public.onboarding_runs;
  target_agent public.agents;
  disclosed boolean;
  evidence_id uuid;
begin
  select * into target_run from public.onboarding_runs where site_id = p_site_id;
  if target_run.id is null or not exists (
    select 1 from public.memberships m
    where m.organization_id = target_run.organization_id and m.user_id = p_actor_user_id
      and m.role in ('owner', 'admin', 'editor')) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  select * into target_agent from public.agents where site_id = p_site_id;
  if target_agent.draft_version_id is distinct from p_agent_version_id
    or not ((private.onboarding_steps(p_site_id)->>'agent')::boolean) then
    raise exception 'onboarding_preview_conflict' using errcode = '40001';
  end if;
  disclosed := position('yapay zeka' in lower(coalesce(p_reply, ''))) > 0
    or position('ai assistant' in lower(coalesce(p_reply, ''))) > 0;
  insert into public.onboarding_preview_evidence(
    run_id, organization_id, site_id, agent_version_id, prompt, reply,
    handoff_offered, ai_disclosed, passed, created_by
  ) values (
    target_run.id, target_run.organization_id, p_site_id, p_agent_version_id,
    btrim(p_prompt), p_reply, coalesce(p_handoff_offered, false), disclosed, disclosed,
    p_actor_user_id
  ) returning id into evidence_id;
  return evidence_id;
end;
$$;

create function public.publish_onboarding(p_site_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target_run public.onboarding_runs;
  target_agent public.agents;
  steps jsonb;
  step text;
  published_id uuid;
begin
  select * into target_run from public.onboarding_runs where site_id = p_site_id for update;
  if target_run.id is null or not (select private.has_organization_role(
    target_run.organization_id, array['owner', 'admin', 'editor'])) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  if target_run.status = 'published' then
    raise exception 'onboarding_already_published' using errcode = '40001';
  end if;
  steps := private.onboarding_steps(p_site_id);
  foreach step in array array['site', 'knowledge', 'agent', 'schema', 'result', 'route', 'test'] loop
    if not (steps->>step)::boolean then
      raise exception 'onboarding_step_missing' using errcode = '55000', detail = step;
    end if;
  end loop;
  select * into target_agent from public.agents where site_id = p_site_id;
  if target_agent.draft_version_id is null then
    raise exception 'onboarding_step_missing' using errcode = '55000', detail = 'agent';
  end if;
  published_id := public.publish_agent_version(target_agent.id, target_agent.draft_version_id);
  update public.onboarding_runs set status = 'published', published_at = now(),
    published_agent_version_id = published_id, updated_at = now()
  where id = target_run.id;
  return published_id;
end;
$$;

revoke all on function private.reject_onboarding_evidence_change() from public, anon, authenticated, service_role;
revoke all on function private.onboarding_steps(uuid) from public, anon, authenticated, service_role;
revoke all on function public.onboarding_status(uuid) from public, anon, authenticated, service_role;
revoke all on function public.start_onboarding(uuid, text, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.configure_onboarding_route(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.record_onboarding_preview(uuid, uuid, uuid, text, text, boolean) from public, anon, authenticated, service_role;
revoke all on function public.publish_onboarding(uuid) from public, anon, authenticated, service_role;

grant execute on function public.onboarding_status(uuid) to authenticated;
grant execute on function public.start_onboarding(uuid, text, text, text, text) to authenticated;
grant execute on function public.configure_onboarding_route(uuid, text) to authenticated;
grant execute on function public.publish_onboarding(uuid) to authenticated;
grant execute on function public.record_onboarding_preview(uuid, uuid, uuid, text, text, boolean) to service_role;
