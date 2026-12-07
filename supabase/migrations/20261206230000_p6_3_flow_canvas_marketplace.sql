-- P6.3 Advanced flow canvas and template marketplace.
--
-- The canvas is a view and editor over the existing conversion schema
-- (P2.1). Message, field and condition nodes ARE the schema; the canvas adds
-- only an immutable per-version overlay holding node positions and bindings
-- to existing tenant objects (connector = tool, instant result template =
-- result, qualification rubric = route). Saving goes through the existing
-- save/publish/rollback conversion RPCs, so the schema contract, renderers and
-- version history are unchanged.
--
-- Templates are untrusted data. A template version is copied from a schema
-- version with bindings stripped (connector/result/rubric ids are tenant data),
-- scanned in the database for secrets, script injection, unsafe patterns and
-- personal data, and a public version is listed only after a marketplace
-- reviewer outside the author organization approves it. Cloning creates a
-- normal draft schema in the target site; a human publishes it.

-- Marketplace reviewers: Cael staff, managed with the service role. --------------
create table public.marketplace_reviewers (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Canvas overlay: one immutable row per schema version. --------------------------
create table public.flow_canvas_overlays (
  version_id uuid primary key,
  schema_id uuid not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  layout jsonb not null check (jsonb_typeof(layout) = 'object' and pg_column_size(layout) <= 65536),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  foreign key (version_id, schema_id, organization_id, site_id)
    references public.conversion_schema_versions(id, schema_id, organization_id, site_id) on delete cascade
);
create index flow_canvas_overlays_schema_idx on public.flow_canvas_overlays(schema_id);
create index flow_canvas_overlays_tenant_idx on public.flow_canvas_overlays(organization_id, site_id);

-- Templates ---------------------------------------------------------------------
create table public.flow_templates (
  id uuid primary key default gen_random_uuid(),
  owner_organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 120),
  description text not null default '' check (char_length(description) <= 500),
  visibility text not null check (visibility in ('private', 'public')),
  partner_name text check (partner_name is null or char_length(trim(partner_name)) between 2 and 80),
  partner_url text check (partner_url is null or (char_length(partner_url) <= 300 and partner_url ~ '^https://[a-z0-9.-]+(/[a-zA-Z0-9._~/%-]*)?$')),
  latest_version integer not null default 0 check (latest_version >= 0),
  published_version integer check (published_version is null or published_version > 0),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_organization_id, name)
);
create index flow_templates_public_idx on public.flow_templates(visibility) where published_version is not null;

create table public.flow_template_versions (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.flow_templates(id) on delete cascade,
  owner_organization_id uuid not null references public.organizations(id) on delete cascade,
  version integer not null check (version > 0),
  definition jsonb not null check (jsonb_typeof(definition) = 'object'),
  layout jsonb not null check (jsonb_typeof(layout) = 'object' and pg_column_size(layout) <= 65536),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  scan_status text not null check (scan_status in ('passed', 'failed')),
  scan_findings jsonb not null default '[]'::jsonb check (jsonb_typeof(scan_findings) = 'array'),
  review_status text not null check (review_status in ('not_required', 'pending', 'approved', 'rejected', 'blocked')),
  review_note text check (review_note is null or char_length(review_note) between 3 and 500),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  published_at timestamptz,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (template_id, version)
);
create index flow_template_versions_review_idx on public.flow_template_versions(review_status) where review_status = 'pending';
create index flow_template_versions_owner_idx on public.flow_template_versions(owner_organization_id);

create table public.flow_template_clones (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.flow_templates(id) on delete restrict,
  template_version integer not null check (template_version > 0),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  schema_id uuid not null references public.conversion_schemas(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (schema_id)
);
create index flow_template_clones_tenant_idx on public.flow_template_clones(organization_id, site_id);
create index flow_template_clones_template_idx on public.flow_template_clones(template_id);

-- Append-only audit, visible only to the organization that acted: a clone is
-- never reported to the template author (no cross-tenant leakage).
create table public.flow_template_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  template_id uuid not null references public.flow_templates(id) on delete cascade,
  version integer,
  action text not null check (action in ('version_added', 'scan_failed', 'review_requested', 'approved', 'rejected', 'cloned', 'update_applied')),
  actor_user_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create index flow_template_events_org_idx on public.flow_template_events(organization_id, created_at desc);
create index flow_template_events_template_idx on public.flow_template_events(template_id);

-- Guards -------------------------------------------------------------------------
create function private.reject_flow_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'flow_record_immutable' using errcode = '42501';
end;
$$;

create function private.guard_flow_template_version()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.definition is distinct from old.definition or new.layout is distinct from old.layout
    or new.content_hash is distinct from old.content_hash or new.scan_status is distinct from old.scan_status
    or new.scan_findings is distinct from old.scan_findings or new.version is distinct from old.version
    or new.template_id is distinct from old.template_id or new.owner_organization_id is distinct from old.owner_organization_id
    or old.review_status <> 'pending'
  then raise exception 'flow_record_immutable' using errcode = '42501'; end if;
  return new;
end;
$$;

create trigger flow_canvas_overlays_immutable before update on public.flow_canvas_overlays
  for each row execute function private.reject_flow_mutation();
create trigger flow_template_versions_guard before update on public.flow_template_versions
  for each row execute function private.guard_flow_template_version();
create trigger flow_template_events_append_only before update on public.flow_template_events
  for each row execute function private.reject_flow_mutation();

-- Helpers --------------------------------------------------------------------------
create function private.is_marketplace_reviewer()
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.has_active_session())
    and exists (select 1 from public.marketplace_reviewers r where r.user_id = (select auth.uid()));
$$;

-- Lets the app show the review queue; it reveals only the caller's own status.
create function public.am_marketplace_reviewer()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_marketplace_reviewer();
$$;

create function private.require_flow_actor(p_organization_id uuid, p_roles text[])
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null
    or not (select private.has_organization_role(p_organization_id, p_roles))
  then raise exception 'flow_permission_denied' using errcode = '42501'; end if;
  return (select auth.uid());
end;
$$;

-- Layout: {"positions": {nodeId: {"x": n, "y": n}}, "bindings": [{nodeId, kind, targetId, stepId}]}
create function private.assert_flow_layout(p_layout jsonb)
returns void language plpgsql immutable set search_path = '' as $$
declare item jsonb; key text; node_ids text[] := '{}';
begin
  if jsonb_typeof(p_layout) is distinct from 'object'
    or pg_column_size(p_layout) > 65536
    or (p_layout ? 'positions' and jsonb_typeof(p_layout->'positions') is distinct from 'object')
    or (p_layout ? 'bindings' and jsonb_typeof(p_layout->'bindings') is distinct from 'array')
    or coalesce(jsonb_array_length(p_layout->'bindings'), 0) > 50
    or exists (select 1 from jsonb_object_keys(p_layout) k where k not in ('positions', 'bindings'))
  then raise exception 'flow_invalid_layout' using errcode = '22023'; end if;
  for key, item in select * from jsonb_each(coalesce(p_layout->'positions', '{}'::jsonb)) loop
    if key !~ '^(step|field|cond|tool|result|route):[a-z][a-z0-9_]{0,49}$'
      or jsonb_typeof(item->'x') is distinct from 'number' or jsonb_typeof(item->'y') is distinct from 'number'
      or abs((item->>'x')::numeric) > 100000 or abs((item->>'y')::numeric) > 100000
    then raise exception 'flow_invalid_layout' using errcode = '22023'; end if;
  end loop;
  for item in select value from jsonb_array_elements(coalesce(p_layout->'bindings', '[]'::jsonb)) loop
    if jsonb_typeof(item) is distinct from 'object'
      or coalesce(item->>'nodeId', '') !~ '^[a-z][a-z0-9_]{1,49}$'
      or item->>'nodeId' = any(node_ids)
      or item->>'kind' not in ('tool', 'result', 'route')
      or coalesce(item->>'targetId', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(item->>'stepId', '') !~ '^[a-z][a-z0-9_]{1,49}$'
    then raise exception 'flow_invalid_layout' using errcode = '22023'; end if;
    node_ids := array_append(node_ids, item->>'nodeId');
  end loop;
end;
$$;

-- Authoritative canvas problems: broken bindings, detached nodes, conditions
-- that can never match. Cycles cannot be stored: the P2.1 definition guard
-- rejects a condition on a later field or on itself.
create function private.flow_canvas_problems(p_organization_id uuid, p_site_id uuid, p_definition jsonb, p_layout jsonb)
returns text[] language plpgsql stable security definer set search_path = '' as $$
declare
  problems text[] := '{}';
  item jsonb;
  field jsonb;
  condition jsonb;
  source jsonb;
  connector public.connector_configs;
  step_ids text[];
begin
  select coalesce(array_agg(s->>'id'), '{}') into step_ids from jsonb_array_elements(p_definition->'steps') s;
  for item in select value from jsonb_array_elements(coalesce(p_layout->'bindings', '[]'::jsonb)) loop
    if not (item->>'stepId' = any(step_ids)) then
      problems := array_append(problems, 'dead_end');
    end if;
    if item->>'kind' = 'tool' then
      select * into connector from public.connector_configs c where c.id = (item->>'targetId')::uuid;
      if connector.id is null or connector.organization_id <> p_organization_id
        or (connector.site_id is not null and connector.site_id <> p_site_id)
        or not connector.enabled
        or (connector.token_expires_at is not null and connector.token_expires_at <= now())
      then problems := array_append(problems, 'broken_connector'); end if;
    elsif item->>'kind' = 'result' then
      if not exists (select 1 from public.result_templates t where t.id = (item->>'targetId')::uuid
        and t.organization_id = p_organization_id and t.site_id = p_site_id and t.published_version_id is not null)
      then problems := array_append(problems, 'missing_result_template'); end if;
    else
      if not exists (select 1 from public.qualification_rubrics r where r.id = (item->>'targetId')::uuid
        and r.organization_id = p_organization_id and r.site_id = p_site_id)
      then problems := array_append(problems, 'missing_route'); end if;
    end if;
  end loop;
  for field in select value from jsonb_array_elements(p_definition->'fields') loop
    for condition in select value from jsonb_array_elements(coalesce(field->'conditions', '[]'::jsonb)) loop
      if condition->>'operator' in ('equals', 'contains') then
        select f into source from jsonb_array_elements(p_definition->'fields') f where f->>'id' = condition->>'fieldId';
        if source->>'type' in ('select', 'multi') and not exists (
          select 1 from jsonb_array_elements(source->'options') o where o->>'value' = condition->>'value')
        then problems := array_append(problems, 'unreachable_field'); end if;
      end if;
    end loop;
  end loop;
  return (select coalesce(array_agg(distinct p order by p), '{}') from unnest(problems) p);
end;
$$;

create function private.raise_flow_problems(p_problems text[])
returns void language plpgsql immutable set search_path = '' as $$
begin
  if coalesce(array_length(p_problems, 1), 0) > 0 then
    raise exception 'flow_%', p_problems[1] using errcode = '22023';
  end if;
end;
$$;

-- Template content keeps positions of schema nodes only; bindings are dropped.
create function private.sanitize_flow_layout(p_layout jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('positions', coalesce((
    select jsonb_object_agg(key, jsonb_build_object('x', value->'x', 'y', value->'y'))
    from jsonb_each(coalesce(p_layout->'positions', '{}'::jsonb))
    where key ~ '^(step|field|cond|route):[a-z][a-z0-9_]{0,49}$'
      and jsonb_typeof(value->'x') = 'number' and jsonb_typeof(value->'y') = 'number'
  ), '{}'::jsonb), 'bindings', '[]'::jsonb);
$$;

-- Automatic security scan. Findings hold a code and a count, never the matched
-- text, so a leaked secret is not copied into the findings either.
create function private.scan_flow_template(p_content jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  value_text text;
  pattern_text text;
  counts jsonb := '{}'::jsonb;
  rule record;
begin
  for value_text in
    select v #>> '{}' from jsonb_path_query(p_content, 'strict $.** ? (@.type() == "string")') v
  loop
    for rule in select * from (values
      ('secret_key', '(sk|pk|rk)_(live|test)_[a-z0-9]{8,}|\msk-[a-z0-9_-]{16,}|akia[0-9a-z]{16}|\mgh[pousr]_[a-z0-9]{20,}|xox[abpr]-[a-z0-9-]{10,}|-----begin [a-z ]*private key|eyj[a-z0-9_-]{10,}\.[a-z0-9_-]{10,}\.|(password|passwd|secret|api[_-]?key|access[_-]?token)\s*[:=]\s*[^\s]{6,}'),
      ('script_injection', '<\s*/?\s*(script|iframe|object|embed|svg|img|style|link|meta)\M|(javascript|vbscript)\s*:|data\s*:\s*text/html|\mon[a-z]{3,}\s*=\s*["''`a-z]'),
      ('hidden_control', '[​-‏‪-‮⁦-⁩]'),
      ('insecure_url', 'http://'),
      ('personal_data', '[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}|\+?[0-9][0-9 ().-]{8,}[0-9]|\mtr[0-9]{2}[0-9 ]{20,}'),
      ('tenant_url', 'https://')
    ) as r(code, pattern) loop
      if value_text ~* rule.pattern then
        counts := jsonb_set(counts, array[rule.code], to_jsonb(coalesce((counts->>rule.code)::int, 0) + 1));
      end if;
    end loop;
  end loop;
  -- Catastrophic backtracking (ReDoS): a quantified group that is quantified again.
  for pattern_text in
    select f->'validations'->>'pattern' from jsonb_array_elements(coalesce(p_content->'definition'->'fields', '[]'::jsonb)) f
    where f->'validations' ? 'pattern'
  loop
    if pattern_text ~ '\([^)]*[+*}][^)]*\)\s*[+*{]' then
      counts := jsonb_set(counts, '{unsafe_pattern}', to_jsonb(coalesce((counts->>'unsafe_pattern')::int, 0) + 1));
    end if;
  end loop;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'code', key,
      'severity', case when key in ('personal_data', 'tenant_url') then 'public' else 'block' end,
      'count', value::int) order by key)
    from jsonb_each_text(counts)
  ), '[]'::jsonb);
end;
$$;

create function private.add_flow_template_version(p_template public.flow_templates, p_schema_version_id uuid, p_actor uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  source public.conversion_schema_versions;
  overlay_layout jsonb;
  clean_layout jsonb;
  findings jsonb;
  passed boolean;
  next_version integer;
  new_id uuid;
  review text;
begin
  select * into source from public.conversion_schema_versions v
  where v.id = p_schema_version_id and v.organization_id = p_template.owner_organization_id;
  if source.id is null then raise exception 'flow_template_source_not_found' using errcode = 'P0002'; end if;
  perform private.assert_conversion_definition(source.definition);
  select o.layout into overlay_layout from public.flow_canvas_overlays o where o.version_id = source.id;
  clean_layout := private.sanitize_flow_layout(coalesce(overlay_layout, '{}'::jsonb));
  findings := private.scan_flow_template(jsonb_build_object(
    'definition', source.definition, 'layout', clean_layout,
    'meta', jsonb_build_object('name', p_template.name, 'description', p_template.description,
      'partner', coalesce(p_template.partner_name, ''))));
  passed := case when p_template.visibility = 'public' then jsonb_array_length(findings) = 0
    else not exists (select 1 from jsonb_array_elements(findings) f where f->>'severity' = 'block') end;
  review := case when not passed then 'blocked' when p_template.visibility = 'public' then 'pending' else 'not_required' end;
  next_version := p_template.latest_version + 1;
  insert into public.flow_template_versions(template_id, owner_organization_id, version, definition, layout,
    content_hash, scan_status, scan_findings, review_status, published_at, created_by)
  values (p_template.id, p_template.owner_organization_id, next_version, source.definition, clean_layout,
    encode(sha256(convert_to(source.definition::text || clean_layout::text, 'UTF8')), 'hex'),
    case when passed then 'passed' else 'failed' end, findings, review,
    case when review = 'not_required' then now() end, p_actor)
  returning id into new_id;
  update public.flow_templates set latest_version = next_version,
    published_version = case when review = 'not_required' then next_version else published_version end,
    updated_at = now()
  where id = p_template.id;
  insert into public.flow_template_events(organization_id, template_id, version, action, actor_user_id)
  values (p_template.owner_organization_id, p_template.id, next_version,
    case when not passed then 'scan_failed' when review = 'pending' then 'review_requested' else 'version_added' end, p_actor);
  return new_id;
end;
$$;

-- Canvas RPCs -----------------------------------------------------------------------
create function public.save_flow_canvas_draft(
  p_site_id uuid, p_schema_id uuid, p_expected_draft_id uuid,
  p_name text, p_definition jsonb, p_layout jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare target_site public.sites; actor uuid; new_version public.conversion_schema_versions; version_id uuid;
begin
  select * into target_site from public.sites where id = p_site_id and is_active;
  if target_site.id is null then raise exception 'flow_permission_denied' using errcode = '42501'; end if;
  actor := private.require_flow_actor(target_site.organization_id, array['owner', 'admin', 'editor']);
  perform private.assert_flow_layout(p_layout);
  perform private.assert_conversion_definition(p_definition);
  perform private.raise_flow_problems(private.flow_canvas_problems(target_site.organization_id, target_site.id, p_definition, p_layout));
  version_id := public.save_conversion_schema_draft(p_site_id, p_schema_id, p_expected_draft_id, p_name, p_definition);
  select * into new_version from public.conversion_schema_versions where id = version_id;
  insert into public.flow_canvas_overlays(version_id, schema_id, organization_id, site_id, layout, created_by)
  values (new_version.id, new_version.schema_id, new_version.organization_id, new_version.site_id,
    jsonb_build_object('positions', coalesce(p_layout->'positions', '{}'::jsonb), 'bindings', coalesce(p_layout->'bindings', '[]'::jsonb)), actor);
  return new_version.id;
end;
$$;

-- Bindings are checked again at publish time: a connector may have been
-- disabled or expired after the draft was saved.
create function public.publish_flow_canvas_version(p_schema_id uuid, p_version_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target_version public.conversion_schema_versions; overlay_layout jsonb;
begin
  select * into target_version from public.conversion_schema_versions where id = p_version_id and schema_id = p_schema_id;
  if target_version.id is null then raise exception 'flow_permission_denied' using errcode = '42501'; end if;
  perform private.require_flow_actor(target_version.organization_id, array['owner', 'admin', 'editor']);
  select o.layout into overlay_layout from public.flow_canvas_overlays o where o.version_id = target_version.id;
  perform private.raise_flow_problems(private.flow_canvas_problems(target_version.organization_id, target_version.site_id,
    target_version.definition, coalesce(overlay_layout, '{}'::jsonb)));
  return public.publish_conversion_schema_version(p_schema_id, p_version_id);
end;
$$;

-- Marketplace RPCs --------------------------------------------------------------------
create function public.create_flow_template(
  p_schema_version_id uuid, p_name text, p_description text, p_visibility text,
  p_partner_name text, p_partner_url text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare source public.conversion_schema_versions; actor uuid; template public.flow_templates;
begin
  select * into source from public.conversion_schema_versions where id = p_schema_version_id;
  if source.id is null then raise exception 'flow_permission_denied' using errcode = '42501'; end if;
  if p_visibility not in ('private', 'public') then raise exception 'flow_invalid_visibility' using errcode = '22023'; end if;
  actor := private.require_flow_actor(source.organization_id,
    case when p_visibility = 'public' then array['owner', 'admin'] else array['owner', 'admin', 'editor'] end);
  insert into public.flow_templates(owner_organization_id, name, description, visibility, partner_name, partner_url, created_by)
  values (source.organization_id, trim(p_name), coalesce(trim(p_description), ''), p_visibility,
    nullif(trim(coalesce(p_partner_name, '')), ''), nullif(trim(coalesce(p_partner_url, '')), ''), actor)
  returning * into template;
  perform private.add_flow_template_version(template, source.id, actor);
  return template.id;
end;
$$;

create function public.submit_flow_template_version(p_template_id uuid, p_schema_version_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare template public.flow_templates; actor uuid;
begin
  select * into template from public.flow_templates where id = p_template_id for update;
  if template.id is null then raise exception 'flow_permission_denied' using errcode = '42501'; end if;
  actor := private.require_flow_actor(template.owner_organization_id,
    case when template.visibility = 'public' then array['owner', 'admin'] else array['owner', 'admin', 'editor'] end);
  return private.add_flow_template_version(template, p_schema_version_id, actor);
end;
$$;

create function public.review_flow_template_version(p_version_id uuid, p_decision text, p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target public.flow_template_versions; findings jsonb;
begin
  if not (select private.is_marketplace_reviewer()) then
    raise exception 'flow_review_permission_denied' using errcode = '42501'; end if;
  select * into target from public.flow_template_versions where id = p_version_id for update;
  if target.id is null then raise exception 'flow_review_permission_denied' using errcode = '42501'; end if;
  if exists (select 1 from public.memberships m where m.organization_id = target.owner_organization_id and m.user_id = (select auth.uid()))
    then raise exception 'flow_review_own_template' using errcode = '42501'; end if;
  if target.review_status <> 'pending' or target.scan_status <> 'passed'
    then raise exception 'flow_review_not_pending' using errcode = '40001'; end if;
  if p_decision not in ('approved', 'rejected') then raise exception 'flow_invalid_decision' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p_note, ''))) not between 3 and 500 then raise exception 'flow_review_note_required' using errcode = '22023'; end if;
  if encode(sha256(convert_to(target.definition::text || target.layout::text, 'UTF8')), 'hex') <> target.content_hash
    then raise exception 'flow_template_integrity' using errcode = '22023'; end if;
  findings := private.scan_flow_template(jsonb_build_object('definition', target.definition, 'layout', target.layout));
  if p_decision = 'approved' and jsonb_array_length(findings) > 0 then
    raise exception 'flow_template_scan_failed' using errcode = '22023'; end if;
  update public.flow_template_versions set review_status = p_decision, review_note = trim(p_note),
    reviewed_by = (select auth.uid()), reviewed_at = now(),
    published_at = case when p_decision = 'approved' then now() end
  where id = target.id;
  if p_decision = 'approved' then
    update public.flow_templates set published_version = greatest(coalesce(published_version, 0), target.version), updated_at = now()
    where id = target.template_id;
  end if;
  insert into public.flow_template_events(organization_id, template_id, version, action, actor_user_id)
  values (target.owner_organization_id, target.template_id, target.version, p_decision, (select auth.uid()));
  return target.id;
end;
$$;

-- A version a site may use: its own organization's scanned version, or a
-- public version a reviewer approved.
create function private.usable_flow_template_version(p_version_id uuid, p_organization_id uuid)
returns public.flow_template_versions language plpgsql stable security definer set search_path = '' as $$
declare target public.flow_template_versions;
begin
  select v.* into target from public.flow_template_versions v
  join public.flow_templates t on t.id = v.template_id
  where v.id = p_version_id and v.scan_status = 'passed' and (
    (v.owner_organization_id = p_organization_id and v.review_status in ('not_required', 'approved'))
    or (t.visibility = 'public' and v.review_status = 'approved'));
  if target.id is null then raise exception 'flow_template_not_available' using errcode = 'P0002'; end if;
  if encode(sha256(convert_to(target.definition::text || target.layout::text, 'UTF8')), 'hex') <> target.content_hash
    then raise exception 'flow_template_integrity' using errcode = '22023'; end if;
  return target;
end;
$$;

create function public.clone_flow_template(p_version_id uuid, p_site_id uuid, p_schema_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target_site public.sites; actor uuid; source public.flow_template_versions; version_id uuid; new_version public.conversion_schema_versions;
begin
  select * into target_site from public.sites where id = p_site_id and is_active;
  if target_site.id is null then raise exception 'flow_permission_denied' using errcode = '42501'; end if;
  actor := private.require_flow_actor(target_site.organization_id, array['owner', 'admin', 'editor']);
  source := private.usable_flow_template_version(p_version_id, target_site.organization_id);
  version_id := public.save_conversion_schema_draft(p_site_id, null, null, p_schema_name, source.definition);
  select * into new_version from public.conversion_schema_versions where id = version_id;
  insert into public.flow_canvas_overlays(version_id, schema_id, organization_id, site_id, layout, created_by)
  values (new_version.id, new_version.schema_id, new_version.organization_id, new_version.site_id, source.layout, actor);
  insert into public.flow_template_clones(template_id, template_version, organization_id, site_id, schema_id, created_by)
  values (source.template_id, source.version, target_site.organization_id, target_site.id, new_version.schema_id, actor);
  insert into public.flow_template_events(organization_id, template_id, version, action, actor_user_id)
  values (target_site.organization_id, source.template_id, source.version, 'cloned', actor);
  return new_version.schema_id;
end;
$$;

-- Applying an update writes a new DRAFT of the cloned form; publishing stays a
-- human step on the canvas.
create function public.apply_flow_template_update(p_clone_id uuid, p_version_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare clone public.flow_template_clones; target_schema public.conversion_schemas; actor uuid;
  source public.flow_template_versions; version_id uuid; new_version public.conversion_schema_versions;
begin
  select * into clone from public.flow_template_clones where id = p_clone_id for update;
  if clone.id is null then raise exception 'flow_permission_denied' using errcode = '42501'; end if;
  actor := private.require_flow_actor(clone.organization_id, array['owner', 'admin', 'editor']);
  source := private.usable_flow_template_version(p_version_id, clone.organization_id);
  if source.template_id <> clone.template_id or source.version <= clone.template_version
    then raise exception 'flow_update_not_newer' using errcode = '40001'; end if;
  select * into target_schema from public.conversion_schemas where id = clone.schema_id;
  version_id := public.save_conversion_schema_draft(clone.site_id, target_schema.id, target_schema.draft_version_id,
    target_schema.name, source.definition);
  select * into new_version from public.conversion_schema_versions where id = version_id;
  insert into public.flow_canvas_overlays(version_id, schema_id, organization_id, site_id, layout, created_by)
  values (new_version.id, new_version.schema_id, new_version.organization_id, new_version.site_id, source.layout, actor);
  update public.flow_template_clones set template_version = source.version, updated_at = now() where id = clone.id;
  insert into public.flow_template_events(organization_id, template_id, version, action, actor_user_id)
  values (clone.organization_id, clone.template_id, source.version, 'update_applied', actor);
  return new_version.id;
end;
$$;

-- RLS and grants ------------------------------------------------------------------------
alter table public.marketplace_reviewers enable row level security;
alter table public.flow_canvas_overlays enable row level security;
alter table public.flow_templates enable row level security;
alter table public.flow_template_versions enable row level security;
alter table public.flow_template_clones enable row level security;
alter table public.flow_template_events enable row level security;

revoke all on public.marketplace_reviewers, public.flow_canvas_overlays, public.flow_templates,
  public.flow_template_versions, public.flow_template_clones, public.flow_template_events
  from public, anon, authenticated, service_role;
grant select on public.flow_canvas_overlays, public.flow_templates, public.flow_template_versions,
  public.flow_template_clones, public.flow_template_events to authenticated;
grant select on public.flow_canvas_overlays, public.flow_templates, public.flow_template_versions,
  public.flow_template_clones, public.flow_template_events to service_role;
grant select, insert, delete on public.marketplace_reviewers to service_role;

create policy flow_canvas_overlays_member_select on public.flow_canvas_overlays for select to authenticated
using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor', 'sales', 'viewer'])));
create policy flow_templates_visible_select on public.flow_templates for select to authenticated
using ((select private.is_organization_member(owner_organization_id))
  or (visibility = 'public' and published_version is not null and (select private.has_active_session()))
  or (visibility = 'public' and (select private.is_marketplace_reviewer())));
create policy flow_template_versions_visible_select on public.flow_template_versions for select to authenticated
using ((select private.is_organization_member(owner_organization_id))
  or (review_status = 'approved' and (select private.has_active_session())
    and exists (select 1 from public.flow_templates t where t.id = template_id and t.visibility = 'public'))
  or (review_status = 'pending' and (select private.is_marketplace_reviewer())));
create policy flow_template_clones_member_select on public.flow_template_clones for select to authenticated
using ((select private.is_organization_member(organization_id)));
create policy flow_template_events_member_select on public.flow_template_events for select to authenticated
using ((select private.is_organization_member(organization_id)));

revoke all on function private.reject_flow_mutation() from public, anon, authenticated, service_role;
revoke all on function private.guard_flow_template_version() from public, anon, authenticated, service_role;
revoke all on function private.is_marketplace_reviewer() from public, anon, service_role;
grant execute on function private.is_marketplace_reviewer() to authenticated;
revoke all on function private.require_flow_actor(uuid, text[]) from public, anon, authenticated, service_role;
revoke all on function private.assert_flow_layout(jsonb) from public, anon, authenticated, service_role;
revoke all on function private.flow_canvas_problems(uuid, uuid, jsonb, jsonb) from public, anon, authenticated, service_role;
revoke all on function private.raise_flow_problems(text[]) from public, anon, authenticated, service_role;
revoke all on function private.sanitize_flow_layout(jsonb) from public, anon, authenticated, service_role;
revoke all on function private.scan_flow_template(jsonb) from public, anon, authenticated, service_role;
revoke all on function private.add_flow_template_version(public.flow_templates, uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function private.usable_flow_template_version(uuid, uuid) from public, anon, authenticated, service_role;

revoke all on function public.am_marketplace_reviewer() from public, anon, service_role;
grant execute on function public.am_marketplace_reviewer() to authenticated;
revoke all on function public.save_flow_canvas_draft(uuid, uuid, uuid, text, jsonb, jsonb) from public, anon, service_role;
revoke all on function public.publish_flow_canvas_version(uuid, uuid) from public, anon, service_role;
revoke all on function public.create_flow_template(uuid, text, text, text, text, text) from public, anon, service_role;
revoke all on function public.submit_flow_template_version(uuid, uuid) from public, anon, service_role;
revoke all on function public.review_flow_template_version(uuid, text, text) from public, anon, service_role;
revoke all on function public.clone_flow_template(uuid, uuid, text) from public, anon, service_role;
revoke all on function public.apply_flow_template_update(uuid, uuid) from public, anon, service_role;
grant execute on function public.save_flow_canvas_draft(uuid, uuid, uuid, text, jsonb, jsonb) to authenticated;
grant execute on function public.publish_flow_canvas_version(uuid, uuid) to authenticated;
grant execute on function public.create_flow_template(uuid, text, text, text, text, text) to authenticated;
grant execute on function public.submit_flow_template_version(uuid, uuid) to authenticated;
grant execute on function public.review_flow_template_version(uuid, text, text) to authenticated;
grant execute on function public.clone_flow_template(uuid, uuid, text) to authenticated;
grant execute on function public.apply_flow_template_update(uuid, uuid) to authenticated;

comment on table public.flow_canvas_overlays is 'Canvas positions and tool/result/route bindings for one immutable conversion schema version; the schema stays the source of truth.';
comment on table public.flow_template_versions is 'Immutable template snapshot (bindings stripped), scanned in the database; public versions are listed only after an outside reviewer approves.';
