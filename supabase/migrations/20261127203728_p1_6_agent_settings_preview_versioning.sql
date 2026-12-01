-- P1.6: tenant-safe agent settings, immutable versions, publish/rollback and
-- a database-backed runtime rate limit. Drafts never change the published row.

create table public.agents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  site_id uuid not null references public.sites (id) on delete cascade,
  published_version_id uuid,
  draft_version_id uuid,
  emergency_stop boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, site_id),
  unique (id, organization_id, site_id)
);

create table public.agent_versions (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null,
  organization_id uuid not null,
  site_id uuid not null,
  version_number integer not null check (version_number > 0),
  state text not null check (state in ('draft', 'published', 'archived', 'superseded')),
  agent_name text not null check (char_length(btrim(agent_name)) between 2 and 80),
  tone text not null check (tone in ('professional', 'friendly', 'concise', 'consultative')),
  welcome_message text not null check (char_length(btrim(welcome_message)) between 10 and 500),
  forbidden_topics text[] not null default '{}',
  handoff_policy text not null check (handoff_policy in ('always_offer', 'risk_or_request', 'request_only')),
  provider text not null check (provider ~ '^[a-z][a-z0-9_.-]{0,39}$'),
  model text not null check (model ~ '^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,99}$'),
  per_call_cost_limit_micros bigint not null check (per_call_cost_limit_micros between 0 and 10000000),
  daily_cost_limit_micros bigint not null check (daily_cost_limit_micros between 0 and 1000000000000),
  rate_limit_per_minute integer not null check (rate_limit_per_minute between 1 and 120),
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  foreign key (agent_id, organization_id, site_id)
    references public.agents (id, organization_id, site_id) on delete cascade,
  unique (agent_id, version_number),
  unique (id, agent_id)
);

alter table public.agents
  add constraint agents_published_version_fk
  foreign key (published_version_id, id)
  references public.agent_versions (id, agent_id)
  deferrable initially deferred;

alter table public.agents
  add constraint agents_draft_version_fk
  foreign key (draft_version_id, id)
  references public.agent_versions (id, agent_id)
  deferrable initially deferred;

create table public.agent_version_sources (
  version_id uuid not null references public.agent_versions (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  site_id uuid not null references public.sites (id) on delete cascade,
  source_id uuid not null references public.knowledge_sources (id) on delete restrict,
  primary key (version_id, source_id)
);

create table public.agent_publication_events (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  site_id uuid not null references public.sites (id) on delete cascade,
  action text not null check (action in ('publish', 'rollback', 'emergency_stop_on', 'emergency_stop_off')),
  from_version_id uuid references public.agent_versions (id) on delete restrict,
  to_version_id uuid references public.agent_versions (id) on delete restrict,
  actor_user_id uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

create index agent_versions_agent_created_idx
  on public.agent_versions (agent_id, created_at desc);
create index agent_version_sources_scope_idx
  on public.agent_version_sources (organization_id, site_id, source_id);
create index agent_publication_events_agent_created_idx
  on public.agent_publication_events (agent_id, created_at desc);

alter table public.agents enable row level security;
alter table public.agent_versions enable row level security;
alter table public.agent_version_sources enable row level security;
alter table public.agent_publication_events enable row level security;

create policy agents_select_member on public.agents for select to authenticated
using ((select private.is_organization_member(organization_id)));
create policy agent_versions_select_member on public.agent_versions for select to authenticated
using ((select private.is_organization_member(organization_id)));
create policy agent_version_sources_select_member on public.agent_version_sources for select to authenticated
using ((select private.is_organization_member(organization_id)));
create policy agent_publication_events_select_member on public.agent_publication_events for select to authenticated
using ((select private.is_organization_member(organization_id)));

revoke all on table public.agents, public.agent_versions,
  public.agent_version_sources, public.agent_publication_events from anon, authenticated;
grant select on table public.agents, public.agent_versions,
  public.agent_version_sources, public.agent_publication_events to authenticated;
grant all on table public.agents, public.agent_versions,
  public.agent_version_sources, public.agent_publication_events to service_role;

create function public.save_agent_draft(
  p_site_id uuid,
  p_expected_draft_id uuid,
  p_agent_name text,
  p_tone text,
  p_welcome_message text,
  p_forbidden_topics text[],
  p_handoff_policy text,
  p_provider text,
  p_model text,
  p_per_call_cost_limit_micros bigint,
  p_daily_cost_limit_micros bigint,
  p_rate_limit_per_minute integer,
  p_source_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_site public.sites;
  target_agent public.agents;
  next_number integer;
  created_id uuid := gen_random_uuid();
  normalized_topics text[];
  distinct_source_count integer;
begin
  select * into target_site from public.sites where id = p_site_id;
  if target_site.id is null or not (select private.has_organization_role(
    target_site.organization_id, array['owner', 'admin', 'editor']
  )) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;

  if char_length(btrim(coalesce(p_agent_name, ''))) not between 2 and 80
    or char_length(btrim(coalesce(p_welcome_message, ''))) not between 10 and 500
    or p_tone not in ('professional', 'friendly', 'concise', 'consultative')
    or p_handoff_policy not in ('always_offer', 'risk_or_request', 'request_only')
    or coalesce(p_provider, '') !~ '^[a-z][a-z0-9_.-]{0,39}$'
    or coalesce(p_model, '') !~ '^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,99}$'
    or p_per_call_cost_limit_micros not between 0 and 10000000
    or p_daily_cost_limit_micros not between 0 and 1000000000000
    or p_rate_limit_per_minute not between 1 and 120 then
    raise exception 'invalid_agent_settings' using errcode = '22023';
  end if;

  select coalesce(array_agg(topic order by topic), '{}') into normalized_topics
  from (
    select distinct left(btrim(value), 120) as topic
    from unnest(coalesce(p_forbidden_topics, '{}')) as value
    where btrim(value) <> ''
    limit 30
  ) as topics;

  insert into public.agents (organization_id, site_id)
  values (target_site.organization_id, target_site.id)
  on conflict (organization_id, site_id) do nothing;

  select * into target_agent
  from public.agents
  where organization_id = target_site.organization_id and site_id = target_site.id
  for update;

  if target_agent.draft_version_id is distinct from p_expected_draft_id then
    raise exception 'draft_conflict' using errcode = '40001';
  end if;

  select count(distinct id) into distinct_source_count
  from public.knowledge_sources
  where organization_id = target_site.organization_id
    and site_id = target_site.id
    and id = any(coalesce(p_source_ids, '{}'))
    and publication_status = 'approved'
    and status = 'ready'
    and fresh_until > now();
  if distinct_source_count <> cardinality(coalesce(p_source_ids, '{}')) then
    raise exception 'invalid_agent_sources' using errcode = '22023';
  end if;

  select coalesce(max(version_number), 0) + 1 into next_number
  from public.agent_versions where agent_id = target_agent.id;

  if target_agent.draft_version_id is not null then
    update public.agent_versions set state = 'superseded'
    where id = target_agent.draft_version_id and state = 'draft';
  end if;

  insert into public.agent_versions (
    id, agent_id, organization_id, site_id, version_number, state,
    agent_name, tone, welcome_message, forbidden_topics, handoff_policy,
    provider, model, per_call_cost_limit_micros, daily_cost_limit_micros,
    rate_limit_per_minute, created_by
  ) values (
    created_id, target_agent.id, target_site.organization_id, target_site.id,
    next_number, 'draft', btrim(p_agent_name), p_tone, btrim(p_welcome_message),
    normalized_topics, p_handoff_policy, p_provider, p_model,
    p_per_call_cost_limit_micros, p_daily_cost_limit_micros,
    p_rate_limit_per_minute, (select auth.uid())
  );

  insert into public.agent_version_sources (version_id, organization_id, site_id, source_id)
  select created_id, target_site.organization_id, target_site.id, source_id
  from unnest(coalesce(p_source_ids, '{}')) as source_id;

  update public.agents
  set draft_version_id = created_id, updated_at = now()
  where id = target_agent.id;
  return created_id;
end;
$$;

create function public.publish_agent_version(p_agent_id uuid, p_version_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_agent public.agents;
  target_version public.agent_versions;
  previous_id uuid;
begin
  select * into target_agent from public.agents where id = p_agent_id for update;
  if target_agent.id is null or not (select private.has_organization_role(
    target_agent.organization_id, array['owner', 'admin', 'editor']
  )) then raise exception 'permission_denied' using errcode = '42501'; end if;
  select * into target_version from public.agent_versions
  where id = p_version_id and agent_id = target_agent.id for update;
  if target_version.id is null or target_version.state <> 'draft'
    or target_agent.draft_version_id <> target_version.id then
    raise exception 'publish_conflict' using errcode = '40001';
  end if;
  previous_id := target_agent.published_version_id;
  update public.agent_versions set state = 'archived'
  where id = previous_id and state = 'published';
  update public.agent_versions set state = 'published', published_at = now()
  where id = target_version.id;
  update public.agents set published_version_id = target_version.id,
    draft_version_id = null, updated_at = now() where id = target_agent.id;
  insert into public.agent_publication_events (
    agent_id, organization_id, site_id, action, from_version_id, to_version_id, actor_user_id
  ) values (
    target_agent.id, target_agent.organization_id, target_agent.site_id,
    'publish', previous_id, target_version.id, (select auth.uid())
  );
  return target_version.id;
end;
$$;

create function public.rollback_agent_version(p_agent_id uuid, p_target_version_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_agent public.agents;
  target_version public.agent_versions;
  previous_id uuid;
begin
  select * into target_agent from public.agents where id = p_agent_id for update;
  if target_agent.id is null or not (select private.has_organization_role(
    target_agent.organization_id, array['owner', 'admin', 'editor']
  )) then raise exception 'permission_denied' using errcode = '42501'; end if;
  select * into target_version from public.agent_versions
  where id = p_target_version_id and agent_id = target_agent.id for update;
  if target_version.id is null or target_version.state <> 'archived'
    or target_agent.published_version_id is null then
    raise exception 'rollback_conflict' using errcode = '40001';
  end if;
  previous_id := target_agent.published_version_id;
  update public.agent_versions set state = 'archived' where id = previous_id;
  update public.agent_versions set state = 'published', published_at = now()
  where id = target_version.id;
  update public.agents set published_version_id = target_version.id, updated_at = now()
  where id = target_agent.id;
  insert into public.agent_publication_events (
    agent_id, organization_id, site_id, action, from_version_id, to_version_id, actor_user_id
  ) values (
    target_agent.id, target_agent.organization_id, target_agent.site_id,
    'rollback', previous_id, target_version.id, (select auth.uid())
  );
  return target_version.id;
end;
$$;

create function public.set_agent_emergency_stop(p_agent_id uuid, p_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare target_agent public.agents;
begin
  select * into target_agent from public.agents where id = p_agent_id for update;
  if target_agent.id is null or not (select private.has_organization_role(
    target_agent.organization_id, array['owner', 'admin', 'editor']
  )) then raise exception 'permission_denied' using errcode = '42501'; end if;
  if target_agent.emergency_stop is distinct from p_enabled then
    update public.agents set emergency_stop = p_enabled, updated_at = now()
    where id = target_agent.id;
    insert into public.agent_publication_events (
      agent_id, organization_id, site_id, action, from_version_id, to_version_id, actor_user_id
    ) values (
      target_agent.id, target_agent.organization_id, target_agent.site_id,
      case when p_enabled then 'emergency_stop_on' else 'emergency_stop_off' end,
      target_agent.published_version_id, target_agent.published_version_id, (select auth.uid())
    );
  end if;
  return p_enabled;
end;
$$;

create function public.agent_consume_rate_limit(p_site_id uuid, p_limit integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_limit not between 1 and 120 then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  return private.consume_widget_rate_limit('agent:site:' || p_site_id, p_limit, 60);
end;
$$;

revoke all on function public.save_agent_draft(uuid, uuid, text, text, text, text[], text, text, text, bigint, bigint, integer, uuid[]) from public, anon;
revoke all on function public.publish_agent_version(uuid, uuid) from public, anon;
revoke all on function public.rollback_agent_version(uuid, uuid) from public, anon;
revoke all on function public.set_agent_emergency_stop(uuid, boolean) from public, anon;
revoke all on function public.agent_consume_rate_limit(uuid, integer) from public, anon, authenticated;
grant execute on function public.save_agent_draft(uuid, uuid, text, text, text, text[], text, text, text, bigint, bigint, integer, uuid[]) to authenticated;
grant execute on function public.publish_agent_version(uuid, uuid) to authenticated;
grant execute on function public.rollback_agent_version(uuid, uuid) to authenticated;
grant execute on function public.set_agent_emergency_stop(uuid, boolean) to authenticated;
grant execute on function public.agent_consume_rate_limit(uuid, integer) to service_role;
