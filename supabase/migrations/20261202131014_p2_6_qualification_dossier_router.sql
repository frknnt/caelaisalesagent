-- P2.6 deterministic qualification, evidence-backed dossier and action router.

create table public.qualification_rubrics (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  rubric_key text not null check (rubric_key ~ '^[a-z][a-z0-9_-]{2,49}$'),
  name text not null check (char_length(name) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (organization_id, site_id, rubric_key),
  unique (id, organization_id, site_id)
);

create table public.qualification_rubric_versions (
  id uuid primary key default gen_random_uuid(),
  rubric_id uuid not null,
  organization_id uuid not null,
  site_id uuid not null,
  version integer not null check (version > 0),
  status text not null check (status in ('draft', 'published', 'retired')),
  criteria jsonb not null check (
    jsonb_typeof(criteria) = 'array'
    and jsonb_array_length(criteria) between 1 and 20
  ),
  thresholds jsonb not null check (
    jsonb_typeof(thresholds) = 'object'
    and (thresholds->>'qualified')::integer between 1 and 100
    and (thresholds->>'promising')::integer between 0 and 99
    and (thresholds->>'qualified')::integer > (thresholds->>'promising')::integer
  ),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (rubric_id, organization_id, site_id)
    references public.qualification_rubrics(id, organization_id, site_id) on delete cascade,
  unique (rubric_id, version),
  unique (id, organization_id, site_id),
  check ((status = 'published') = (published_at is not null))
);

create unique index qualification_one_published_version_idx
  on public.qualification_rubric_versions(rubric_id) where status = 'published';

create table public.lead_qualifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  rubric_version_id uuid not null,
  input_hash text not null check (input_hash ~ '^[0-9a-f]{64}$'),
  score smallint not null check (score between 0 and 100),
  band text not null check (band in ('qualified', 'promising', 'developing')),
  reason_codes jsonb not null check (jsonb_typeof(reason_codes) = 'array'),
  evidence jsonb not null check (jsonb_typeof(evidence) = 'array'),
  dossier jsonb not null check (jsonb_typeof(dossier) = 'object'),
  narrative_summary text check (narrative_summary is null or char_length(narrative_summary) <= 2000),
  recommended_route text not null check (recommended_route in ('human', 'booking', 'quote_request', 'nurture', 'self_service')),
  allowed_routes jsonb not null check (jsonb_typeof(allowed_routes) = 'array'),
  created_at timestamptz not null default now(),
  foreign key (rubric_version_id, organization_id, site_id)
    references public.qualification_rubric_versions(id, organization_id, site_id),
  unique (conversation_id, rubric_version_id, input_hash),
  unique (id, organization_id, site_id)
);

create index lead_qualifications_tenant_conversation_idx
  on public.lead_qualifications(organization_id, conversation_id, created_at desc);

create table public.lead_route_decisions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  qualification_id uuid not null,
  route text not null check (route in ('human', 'booking', 'quote_request', 'nurture', 'self_service')),
  idempotency_key text not null check (char_length(idempotency_key) between 16 and 120),
  requested_by uuid not null references auth.users(id),
  status text not null default 'recorded' check (status = 'recorded'),
  created_at timestamptz not null default now(),
  foreign key (qualification_id, organization_id, site_id)
    references public.lead_qualifications(id, organization_id, site_id) on delete cascade,
  unique (qualification_id, idempotency_key)
);

alter table public.qualification_rubrics enable row level security;
alter table public.qualification_rubric_versions enable row level security;
alter table public.lead_qualifications enable row level security;
alter table public.lead_route_decisions enable row level security;

revoke all on public.qualification_rubrics, public.qualification_rubric_versions,
  public.lead_qualifications, public.lead_route_decisions from public, anon, authenticated;
grant select on public.qualification_rubrics, public.qualification_rubric_versions,
  public.lead_qualifications, public.lead_route_decisions to authenticated, service_role;
grant insert, update, delete on public.qualification_rubrics,
  public.qualification_rubric_versions to service_role;
grant insert on public.lead_qualifications, public.lead_route_decisions to service_role;

create policy qualification_rubrics_member_select on public.qualification_rubrics
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner', 'admin', 'editor', 'sales', 'viewer']
)));
create policy qualification_versions_member_select on public.qualification_rubric_versions
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner', 'admin', 'editor', 'sales', 'viewer']
)));
create policy lead_qualifications_member_select on public.lead_qualifications
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner', 'admin', 'editor', 'sales', 'viewer']
)));
create policy lead_routes_member_select on public.lead_route_decisions
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner', 'admin', 'editor', 'sales', 'viewer']
)));

create function public.ensure_default_qualification_rubric(
  p_organization_id uuid,
  p_site_id uuid
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_id uuid;
  version_id uuid;
begin
  if not exists (
    select 1 from public.sites s
    where s.id = p_site_id and s.organization_id = p_organization_id
  ) then
    raise exception 'qualification_site_denied' using errcode = '42501';
  end if;

  insert into public.qualification_rubrics(organization_id, site_id, rubric_key, name)
  values (p_organization_id, p_site_id, 'cael-default', 'Cael default qualification')
  on conflict (organization_id, site_id, rubric_key)
  do update set name = public.qualification_rubrics.name
  returning id into target_id;

  insert into public.qualification_rubric_versions(
    rubric_id, organization_id, site_id, version, status, criteria, thresholds, published_at
  ) values (
    target_id, p_organization_id, p_site_id, 1, 'published',
    '[{"key":"need","weight":30,"fields":["need","goal","challenge","intent"],"required":true},{"key":"budget","weight":25,"fields":["budget","budget_range"],"required":false},{"key":"timeline","weight":20,"fields":["timeline","timeframe","start_date"],"required":false},{"key":"authority","weight":15,"fields":["authority","role","decision_role"],"required":false},{"key":"engagement","weight":10,"fields":["engagement","result","completed_form"],"required":false}]'::jsonb,
    '{"qualified":75,"promising":45}'::jsonb, now()
  ) on conflict (rubric_id, version) do nothing;

  select id into version_id from public.qualification_rubric_versions
  where rubric_id = target_id and status = 'published';
  return version_id;
end;
$$;

create function public.record_lead_qualification(
  p_conversation_id uuid,
  p_rubric_version_id uuid,
  p_input_hash text,
  p_score integer,
  p_band text,
  p_reason_codes jsonb,
  p_evidence jsonb,
  p_dossier jsonb,
  p_narrative_summary text,
  p_recommended_route text,
  p_allowed_routes jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  conversation public.conversations;
  rubric public.qualification_rubric_versions;
  qualification_id uuid;
begin
  select * into conversation from public.conversations where id = p_conversation_id;
  select * into rubric from public.qualification_rubric_versions
    where id = p_rubric_version_id and status = 'published';
  if conversation.id is null or rubric.id is null
    or conversation.organization_id <> rubric.organization_id
    or conversation.site_id <> rubric.site_id
  then
    raise exception 'qualification_target_denied' using errcode = '42501';
  end if;
  if p_score not between 0 and 100
    or p_band not in ('qualified', 'promising', 'developing')
    or jsonb_typeof(p_reason_codes) <> 'array'
    or jsonb_typeof(p_evidence) <> 'array'
    or jsonb_typeof(p_dossier) <> 'object'
    or jsonb_typeof(p_allowed_routes) <> 'array'
    or not (p_allowed_routes ? p_recommended_route)
  then
    raise exception 'invalid_qualification' using errcode = '22023';
  end if;
  insert into public.lead_qualifications(
    organization_id, site_id, conversation_id, rubric_version_id, input_hash,
    score, band, reason_codes, evidence, dossier, narrative_summary,
    recommended_route, allowed_routes
  ) values (
    conversation.organization_id, conversation.site_id, conversation.id, rubric.id,
    p_input_hash, p_score, p_band, p_reason_codes, p_evidence, p_dossier,
    nullif(left(p_narrative_summary, 2000), ''), p_recommended_route, p_allowed_routes
  ) on conflict (conversation_id, rubric_version_id, input_hash)
    do update set input_hash = public.lead_qualifications.input_hash
  returning id into qualification_id;
  return qualification_id;
end;
$$;

create function public.route_qualified_lead(
  p_qualification_id uuid,
  p_route text,
  p_idempotency_key text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.lead_qualifications;
  decision_id uuid;
begin
  select * into target from public.lead_qualifications where id = p_qualification_id;
  if target.id is null or not (select private.has_organization_role(
    target.organization_id, array['owner', 'admin', 'editor', 'sales']
  )) then
    raise exception 'route_permission_denied' using errcode = '42501';
  end if;
  if p_route not in ('human', 'booking', 'quote_request', 'nurture', 'self_service')
    or not (target.allowed_routes ? p_route)
    or char_length(p_idempotency_key) not between 16 and 120
  then
    raise exception 'route_not_allowed' using errcode = '42501';
  end if;
  insert into public.lead_route_decisions(
    organization_id, site_id, qualification_id, route, idempotency_key, requested_by
  ) values (
    target.organization_id, target.site_id, target.id, p_route, p_idempotency_key, auth.uid()
  ) on conflict (qualification_id, idempotency_key)
    do update set idempotency_key = public.lead_route_decisions.idempotency_key
  returning id into decision_id;
  return decision_id;
end;
$$;

revoke all on function public.ensure_default_qualification_rubric(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.record_lead_qualification(uuid, uuid, text, integer, text, jsonb, jsonb, jsonb, text, text, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.route_qualified_lead(uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function public.ensure_default_qualification_rubric(uuid, uuid) to service_role;
grant execute on function public.record_lead_qualification(uuid, uuid, text, integer, text, jsonb, jsonb, jsonb, text, text, jsonb) to service_role;
grant execute on function public.route_qualified_lead(uuid, text, text) to authenticated;
