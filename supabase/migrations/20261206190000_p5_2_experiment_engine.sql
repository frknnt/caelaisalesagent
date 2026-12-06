-- P5.2 experiment engine and question-level CRO.
-- Sticky deterministic assignment, exposure-gated conversion attribution,
-- version freeze after start, pause/rollback and human-approved winners.

create table public.experiments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  experiment_key text not null check (experiment_key ~ '^[a-z][a-z0-9_-]{1,63}$'),
  version integer not null default 1 check (version between 1 and 10000),
  name text not null check (char_length(name) between 2 and 120),
  hypothesis text not null default '' check (char_length(hypothesis) <= 500),
  schema_id uuid,
  target_field_key text not null check (target_field_key ~ '^[a-z][a-z0-9_-]{0,63}$'),
  primary_metric text not null check (primary_metric in ('qualified','revenue')),
  secondary_metrics text[] not null default array['completion','booking']::text[]
    check (secondary_metrics <@ array['completion','booking']::text[]),
  min_sample_per_variant integer not null default 100 check (min_sample_per_variant between 30 and 100000),
  assignment_salt text not null default replace(gen_random_uuid()::text, '-', '')
    check (assignment_salt ~ '^[0-9a-f]{32}$'),
  status text not null default 'draft'
    check (status in ('draft','running','paused','rolled_back','completed')),
  config_hash text check (config_hash is null or config_hash ~ '^[0-9a-f]{64}$'),
  started_at timestamptz,
  paused_at timestamptz,
  ended_at timestamptz,
  rollback_reason text check (rollback_reason is null or char_length(rollback_reason) between 3 and 300),
  winner_variant_id uuid,
  winner_approved_by uuid references auth.users(id) on delete set null,
  winner_approved_at timestamptz,
  winner_note text check (winner_note is null or char_length(winner_note) between 3 and 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, site_id) references public.sites(organization_id, id) on delete cascade,
  foreign key (schema_id, organization_id, site_id)
    references public.conversion_schemas(id, organization_id, site_id) on delete restrict,
  unique (organization_id, site_id, experiment_key, version),
  unique (id, organization_id),
  check ((status = 'draft') = (config_hash is null)),
  check ((status = 'completed') = (winner_variant_id is not null)),
  check ((winner_variant_id is null) = (winner_approved_at is null)),
  check (status <> 'rolled_back' or rollback_reason is not null)
);

-- One live (running or paused) version per experiment key and per question.
create unique index experiments_one_live_key_idx on public.experiments (site_id, experiment_key)
  where status in ('running','paused');
create unique index experiments_one_live_question_idx on public.experiments (site_id, target_field_key)
  where status in ('running','paused');
create index experiments_org_status_idx on public.experiments (organization_id, status, updated_at desc);

create table public.experiment_variants (
  id uuid primary key default gen_random_uuid(),
  experiment_id uuid not null,
  organization_id uuid not null,
  variant_key text not null check (variant_key ~ '^[a-z][a-z0-9_-]{0,39}$'),
  name text not null check (char_length(name) between 1 and 80),
  is_control boolean not null default false,
  weight integer not null check (weight between 0 and 10000),
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  created_at timestamptz not null default now(),
  foreign key (experiment_id, organization_id)
    references public.experiments(id, organization_id) on delete cascade,
  unique (experiment_id, variant_key),
  unique (id, experiment_id),
  check (not is_control or config = '{}'::jsonb)
);
create unique index experiment_variants_one_control_idx on public.experiment_variants (experiment_id)
  where is_control;

alter table public.experiments
  add foreign key (winner_variant_id, id) references public.experiment_variants(id, experiment_id)
  deferrable initially deferred;

create table public.experiment_assignments (
  id uuid primary key default gen_random_uuid(),
  experiment_id uuid not null,
  organization_id uuid not null,
  site_id uuid not null,
  variant_id uuid not null,
  subject_kind text not null check (subject_kind in ('visitor','session')),
  subject_id uuid not null,
  bucket integer not null check (bucket between 0 and 9999),
  assigned_at timestamptz not null default now(),
  foreign key (experiment_id, organization_id)
    references public.experiments(id, organization_id) on delete cascade,
  foreign key (variant_id, experiment_id)
    references public.experiment_variants(id, experiment_id) on delete cascade,
  unique (experiment_id, subject_kind, subject_id),
  unique (id, experiment_id, variant_id)
);

create table public.experiment_exposures (
  id bigint generated always as identity primary key,
  experiment_id uuid not null,
  organization_id uuid not null,
  assignment_id uuid not null,
  variant_id uuid not null,
  session_id uuid not null,
  exposed_at timestamptz not null default now(),
  foreign key (experiment_id, organization_id)
    references public.experiments(id, organization_id) on delete cascade,
  foreign key (assignment_id, experiment_id, variant_id)
    references public.experiment_assignments(id, experiment_id, variant_id) on delete cascade,
  unique (experiment_id, session_id)
);
create index experiment_exposures_assignment_idx on public.experiment_exposures (assignment_id, exposed_at);
create index experiment_exposures_session_idx on public.experiment_exposures (organization_id, session_id);

create table public.experiment_conversions (
  id bigint generated always as identity primary key,
  experiment_id uuid not null,
  organization_id uuid not null,
  assignment_id uuid not null,
  variant_id uuid not null,
  metric text not null check (metric in ('qualified','revenue','completion','booking')),
  source text not null check (source in ('analytics','crm')),
  source_ref uuid not null,
  value_minor bigint check (value_minor is null or value_minor >= 0),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  occurred_at timestamptz not null,
  recorded_at timestamptz not null default now(),
  foreign key (experiment_id, organization_id)
    references public.experiments(id, organization_id) on delete cascade,
  foreign key (assignment_id, experiment_id, variant_id)
    references public.experiment_assignments(id, experiment_id, variant_id) on delete cascade,
  unique (experiment_id, metric, source_ref),
  check ((metric = 'revenue') = (value_minor is not null)),
  check ((value_minor is null) = (currency is null))
);
create index experiment_conversions_variant_idx on public.experiment_conversions (experiment_id, variant_id, metric);

create table public.experiment_decisions (
  id bigint generated always as identity primary key,
  experiment_id uuid not null,
  organization_id uuid not null,
  action text not null check (action in ('create','start','pause','resume','rollback','approve_winner')),
  actor_user_id uuid references auth.users(id) on delete set null,
  note text check (note is null or char_length(note) <= 500),
  variant_id uuid,
  sample_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(sample_snapshot) = 'object'),
  created_at timestamptz not null default now(),
  foreign key (experiment_id, organization_id)
    references public.experiments(id, organization_id) on delete cascade
);
create index experiment_decisions_timeline_idx on public.experiment_decisions (experiment_id, created_at);

-- Privacy: subject links are pseudonymous; erasure cuts them, counts remain.
insert into private.personal_data_inventory(table_name,category,erasure,note) values
  ('experiment_assignments','analytics','anonymize','Variant assignment; visitor or session link is replaced on erasure'),
  ('experiment_exposures','analytics','anonymize','Exposure per technical session; session link is replaced on erasure')
on conflict (table_name) do update set category=excluded.category,erasure=excluded.erasure,note=excluded.note;

create function private.anonymize_experiment_subject_on_delete()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.experiment_assignments set subject_id = gen_random_uuid()
  where organization_id = old.organization_id and subject_id = old.id;
  update public.experiment_exposures set session_id = gen_random_uuid()
  where organization_id = old.organization_id and session_id = old.id;
  return old;
end;
$$;
revoke all on function private.anonymize_experiment_subject_on_delete() from public, anon, authenticated, service_role;

create trigger experiment_anonymize_visitor_before_delete before delete on public.visitor_identities
for each row execute function private.anonymize_experiment_subject_on_delete();
create trigger experiment_anonymize_widget_session_before_delete before delete on public.widget_sessions
for each row execute function private.anonymize_experiment_subject_on_delete();

-- Version freeze ---------------------------------------------------------------

create function private.guard_experiment_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    -- Tenant or site deletion cascades (trigger depth > 1); direct deletes are frozen.
    if old.status <> 'draft' and pg_trigger_depth() = 1 then
      raise exception 'experiment_version_frozen' using errcode = '55000';
    end if;
    return old;
  end if;
  if old.status <> 'draft' and (
    new.organization_id, new.site_id, new.experiment_key, new.version, new.name, new.hypothesis,
    new.schema_id, new.target_field_key, new.primary_metric, new.secondary_metrics,
    new.min_sample_per_variant, new.assignment_salt, new.config_hash, new.started_at, new.created_by
  ) is distinct from (
    old.organization_id, old.site_id, old.experiment_key, old.version, old.name, old.hypothesis,
    old.schema_id, old.target_field_key, old.primary_metric, old.secondary_metrics,
    old.min_sample_per_variant, old.assignment_salt, old.config_hash, old.started_at, old.created_by
  ) then
    raise exception 'experiment_version_frozen' using errcode = '55000';
  end if;
  if new.status is distinct from old.status and not (
    (old.status = 'draft' and new.status = 'running')
    or (old.status = 'running' and new.status in ('paused','rolled_back','completed'))
    or (old.status = 'paused' and new.status in ('running','rolled_back','completed'))
  ) then
    raise exception 'experiment_transition_invalid' using errcode = '55000';
  end if;
  if old.status in ('rolled_back','completed') then
    raise exception 'experiment_version_frozen' using errcode = '55000';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger experiments_guard_update before update or delete on public.experiments
for each row execute function private.guard_experiment_update();

create function private.guard_experiment_variant_change()
returns trigger language plpgsql set search_path = '' as $$
declare
  parent_status text;
begin
  select e.status into parent_status from public.experiments e
  where e.id = coalesce(new.experiment_id, old.experiment_id);
  -- A cascading delete of the parent experiment has already removed it.
  if parent_status is not null and parent_status <> 'draft' then
    raise exception 'experiment_version_frozen' using errcode = '55000';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger experiment_variants_guard_change before insert or update or delete on public.experiment_variants
for each row execute function private.guard_experiment_variant_change();

-- Ledgers are append-only for every role.
create function private.reject_experiment_ledger_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Erasure may cut subject links; nothing else changes on a ledger row.
  if tg_op = 'UPDATE' and tg_table_name = 'experiment_assignments'
    and (new.id, new.experiment_id, new.organization_id, new.site_id, new.variant_id,
      new.subject_kind, new.bucket, new.assigned_at)
      is not distinct from (old.id, old.experiment_id, old.organization_id, old.site_id,
      old.variant_id, old.subject_kind, old.bucket, old.assigned_at) then
    return new;
  end if;
  if tg_op = 'UPDATE' and tg_table_name = 'experiment_exposures'
    and (new.id, new.experiment_id, new.organization_id, new.assignment_id, new.variant_id, new.exposed_at)
      is not distinct from (old.id, old.experiment_id, old.organization_id, old.assignment_id,
      old.variant_id, old.exposed_at) then
    return new;
  end if;
  raise exception 'experiment_ledger_immutable' using errcode = '55000';
end;
$$;

create trigger experiment_assignments_immutable before update on public.experiment_assignments
for each row execute function private.reject_experiment_ledger_mutation();
create trigger experiment_exposures_immutable before update on public.experiment_exposures
for each row execute function private.reject_experiment_ledger_mutation();
create trigger experiment_conversions_immutable before update on public.experiment_conversions
for each row execute function private.reject_experiment_ledger_mutation();
create trigger experiment_decisions_immutable before update on public.experiment_decisions
for each row execute function private.reject_experiment_ledger_mutation();

-- RLS and grants ---------------------------------------------------------------

alter table public.experiments enable row level security;
alter table public.experiment_variants enable row level security;
alter table public.experiment_assignments enable row level security;
alter table public.experiment_exposures enable row level security;
alter table public.experiment_conversions enable row level security;
alter table public.experiment_decisions enable row level security;

revoke all on table public.experiments, public.experiment_variants, public.experiment_assignments,
  public.experiment_exposures, public.experiment_conversions, public.experiment_decisions
  from public, anon, authenticated, service_role;
grant select on table public.experiments, public.experiment_variants, public.experiment_assignments,
  public.experiment_exposures, public.experiment_conversions, public.experiment_decisions
  to authenticated, service_role;

create policy experiments_member_select on public.experiments
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner','admin','editor','sales','viewer'])));
create policy experiment_variants_member_select on public.experiment_variants
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner','admin','editor','sales','viewer'])));
create policy experiment_assignments_member_select on public.experiment_assignments
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner','admin','editor','sales','viewer'])));
create policy experiment_exposures_member_select on public.experiment_exposures
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner','admin','editor','sales','viewer'])));
create policy experiment_conversions_member_select on public.experiment_conversions
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner','admin','editor','sales','viewer'])));
create policy experiment_decisions_member_select on public.experiment_decisions
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner','admin','editor','sales','viewer'])));

-- Helpers ----------------------------------------------------------------------

create function private.experiment_bucket(p_salt text, p_subject_kind text, p_subject_id uuid)
returns integer language sql immutable set search_path = '' as $$
  select (('x' || substr(encode(extensions.digest(convert_to(
    p_salt || ':' || p_subject_kind || ':' || p_subject_id::text, 'utf8'), 'sha256'), 'hex'), 1, 8)
  )::bit(32)::bigint % 10000)::integer
$$;

create function private.experiment_sample(p_experiment_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(v.variant_key, (
    select count(distinct x.assignment_id) from public.experiment_exposures x where x.variant_id = v.id
  )), '{}'::jsonb)
  from public.experiment_variants v where v.experiment_id = p_experiment_id
$$;

-- Caller rule: a signed-in member needs one of the roles; service_role (no user)
-- may run system steps. Winner approval never accepts a system caller.
create function private.require_experiment_actor(p_organization_id uuid, p_roles text[])
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null then
    if current_setting('role', true) = 'service_role'
      or coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role' then
      return null;
    end if;
    raise exception 'experiment_permission_denied' using errcode = '42501';
  end if;
  if not private.has_organization_role(p_organization_id, p_roles) then
    raise exception 'experiment_permission_denied' using errcode = '42501';
  end if;
  return actor;
end;
$$;

revoke all on function private.experiment_bucket(text,text,uuid) from public, anon, authenticated;
revoke all on function private.experiment_sample(uuid) from public, anon, authenticated, service_role;
revoke all on function private.require_experiment_actor(uuid,text[]) from public, anon, authenticated, service_role;

-- Lifecycle RPCs ---------------------------------------------------------------

create function public.create_experiment(
  p_organization_id uuid, p_site_id uuid, p_experiment_key text, p_name text,
  p_target_field_key text, p_primary_metric text, p_variants jsonb,
  p_hypothesis text default '', p_schema_id uuid default null,
  p_secondary_metrics text[] default array['completion','booking']::text[],
  p_min_sample_per_variant integer default 100
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  new_id uuid;
  next_version integer;
  item jsonb;
  config_key text;
begin
  actor := private.require_experiment_actor(p_organization_id, array['owner','admin','editor']);
  if not exists (select 1 from public.sites s where s.id = p_site_id and s.organization_id = p_organization_id) then
    raise exception 'experiment_tenant_denied' using errcode = '42501';
  end if;
  if jsonb_typeof(p_variants) <> 'array' or jsonb_array_length(p_variants) not between 2 and 4 then
    raise exception 'experiment_invalid' using errcode = '22023';
  end if;
  for item in select value from jsonb_array_elements(p_variants) loop
    if jsonb_typeof(item) <> 'object' or jsonb_typeof(coalesce(item -> 'config', '{}'::jsonb)) <> 'object' then
      raise exception 'experiment_invalid' using errcode = '22023';
    end if;
    for config_key in select jsonb_object_keys(coalesce(item -> 'config', '{}'::jsonb)) loop
      if config_key not in ('label','helpText','placeholder')
        or jsonb_typeof(item -> 'config' -> config_key) <> 'string'
        or char_length(item -> 'config' ->> config_key) not between 1 and 240 then
        raise exception 'experiment_variant_config_invalid' using errcode = '22023';
      end if;
    end loop;
  end loop;
  select coalesce(max(version), 0) + 1 into next_version from public.experiments
  where organization_id = p_organization_id and site_id = p_site_id and experiment_key = p_experiment_key;
  insert into public.experiments(organization_id, site_id, experiment_key, version, name, hypothesis,
    schema_id, target_field_key, primary_metric, secondary_metrics, min_sample_per_variant, created_by)
  values (p_organization_id, p_site_id, p_experiment_key, next_version, p_name, coalesce(p_hypothesis, ''),
    p_schema_id, p_target_field_key, p_primary_metric, p_secondary_metrics, p_min_sample_per_variant, actor)
  returning id into new_id;
  insert into public.experiment_variants(experiment_id, organization_id, variant_key, name, is_control, weight, config)
  select new_id, p_organization_id, v ->> 'key', v ->> 'name', coalesce((v ->> 'isControl')::boolean, false),
    (v ->> 'weight')::integer, coalesce(v -> 'config', '{}'::jsonb)
  from jsonb_array_elements(p_variants) v;
  insert into public.experiment_decisions(experiment_id, organization_id, action, actor_user_id)
  values (new_id, p_organization_id, 'create', actor);
  return new_id;
end;
$$;

create function public.start_experiment(p_experiment_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target public.experiments;
  actor uuid;
  variant_count integer;
  control_count integer;
  weight_total integer;
begin
  select * into target from public.experiments where id = p_experiment_id for update;
  if target.id is null then raise exception 'experiment_not_found' using errcode = '42501'; end if;
  actor := private.require_experiment_actor(target.organization_id, array['owner','admin','editor']);
  if target.status <> 'draft' then raise exception 'experiment_transition_invalid' using errcode = '55000'; end if;
  select count(*), count(*) filter (where is_control), coalesce(sum(weight), 0)
  into variant_count, control_count, weight_total
  from public.experiment_variants where experiment_id = target.id;
  if variant_count < 2 or control_count <> 1 or weight_total <> 10000
    or exists (select 1 from public.experiment_variants where experiment_id = target.id and weight = 0) then
    raise exception 'experiment_invalid' using errcode = '22023';
  end if;
  update public.experiments set status = 'running', started_at = now(),
    config_hash = encode(extensions.digest(convert_to(jsonb_build_object(
      'key', target.experiment_key, 'version', target.version, 'field', target.target_field_key,
      'primary', target.primary_metric, 'secondary', target.secondary_metrics,
      'minSample', target.min_sample_per_variant, 'salt', target.assignment_salt,
      'variants', (select jsonb_agg(jsonb_build_object('key', v.variant_key, 'control', v.is_control,
        'weight', v.weight, 'config', v.config) order by v.variant_key)
        from public.experiment_variants v where v.experiment_id = target.id)
    )::text, 'utf8'), 'sha256'), 'hex')
  where id = target.id;
  insert into public.experiment_decisions(experiment_id, organization_id, action, actor_user_id)
  values (target.id, target.organization_id, 'start', actor);
end;
$$;

create function public.set_experiment_paused(p_experiment_id uuid, p_paused boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target public.experiments;
  actor uuid;
begin
  select * into target from public.experiments where id = p_experiment_id for update;
  if target.id is null then raise exception 'experiment_not_found' using errcode = '42501'; end if;
  actor := private.require_experiment_actor(target.organization_id, array['owner','admin','editor']);
  if (p_paused and target.status <> 'running') or (not p_paused and target.status <> 'paused') then
    raise exception 'experiment_transition_invalid' using errcode = '55000';
  end if;
  update public.experiments set status = case when p_paused then 'paused' else 'running' end,
    paused_at = case when p_paused then now() else null end
  where id = target.id;
  insert into public.experiment_decisions(experiment_id, organization_id, action, actor_user_id, note, sample_snapshot)
  values (target.id, target.organization_id, case when p_paused then 'pause' else 'resume' end, actor,
    nullif(trim(coalesce(p_note, '')), ''), private.experiment_sample(target.id));
end;
$$;

create function public.rollback_experiment(p_experiment_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target public.experiments;
  actor uuid;
begin
  select * into target from public.experiments where id = p_experiment_id for update;
  if target.id is null then raise exception 'experiment_not_found' using errcode = '42501'; end if;
  actor := private.require_experiment_actor(target.organization_id, array['owner','admin','editor']);
  if target.status not in ('running','paused') then
    raise exception 'experiment_transition_invalid' using errcode = '55000';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'experiment_reason_required' using errcode = '22023';
  end if;
  update public.experiments set status = 'rolled_back', ended_at = now(), rollback_reason = trim(p_reason)
  where id = target.id;
  insert into public.experiment_decisions(experiment_id, organization_id, action, actor_user_id, note, sample_snapshot)
  values (target.id, target.organization_id, 'rollback', actor, trim(p_reason), private.experiment_sample(target.id));
end;
$$;

-- Only a signed-in owner/admin publishes a winner, after the sample guard and
-- after acknowledging the confidence note.
create function public.approve_experiment_winner(
  p_experiment_id uuid, p_variant_id uuid, p_note text, p_acknowledged_uncertainty boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare
  target public.experiments;
  actor uuid := auth.uid();
  sample jsonb;
begin
  select * into target from public.experiments where id = p_experiment_id for update;
  if target.id is null or actor is null
    or not private.has_organization_role(target.organization_id, array['owner','admin']) then
    raise exception 'experiment_permission_denied' using errcode = '42501';
  end if;
  if target.status not in ('running','paused') then
    raise exception 'experiment_transition_invalid' using errcode = '55000';
  end if;
  if not exists (select 1 from public.experiment_variants where id = p_variant_id and experiment_id = target.id) then
    raise exception 'experiment_invalid' using errcode = '22023';
  end if;
  if coalesce(p_acknowledged_uncertainty, false) = false or char_length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'experiment_approval_note_required' using errcode = '22023';
  end if;
  sample := private.experiment_sample(target.id);
  if exists (select 1 from jsonb_each_text(sample) s where s.value::integer < target.min_sample_per_variant) then
    raise exception 'experiment_sample_insufficient' using errcode = '55000';
  end if;
  update public.experiments set status = 'completed', ended_at = now(), winner_variant_id = p_variant_id,
    winner_approved_by = actor, winner_approved_at = now(), winner_note = trim(p_note)
  where id = target.id;
  insert into public.experiment_decisions(experiment_id, organization_id, action, actor_user_id, note, variant_id, sample_snapshot)
  values (target.id, target.organization_id, 'approve_winner', actor, trim(p_note), p_variant_id, sample);
end;
$$;

-- Serving: sticky assignment + exposure ----------------------------------------

create function public.assign_experiment_variant(
  p_organization_id uuid, p_site_id uuid, p_session_id uuid, p_experiment_id uuid
) returns table (variant_id uuid, variant_key text, config jsonb, serve_reason text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  target public.experiments;
  subject_kind_value text := 'session';
  subject_value uuid := p_session_id;
  bucket_value integer;
  chosen uuid;
  assignment public.experiment_assignments;
begin
  select * into target from public.experiments e where e.id = p_experiment_id;
  if target.id is null or target.organization_id <> p_organization_id or target.site_id <> p_site_id then
    raise exception 'experiment_tenant_denied' using errcode = '42501';
  end if;
  if target.status = 'draft' then raise exception 'experiment_not_running' using errcode = '55000'; end if;

  if target.status in ('paused','rolled_back') then
    -- No new assignment or exposure: everyone sees the current question.
    return query select v.id, v.variant_key, v.config, target.status
      from public.experiment_variants v where v.experiment_id = target.id and v.is_control;
    return;
  end if;
  if target.status = 'completed' then
    return query select v.id, v.variant_key, v.config, 'published'::text
      from public.experiment_variants v where v.id = target.winner_variant_id;
    return;
  end if;

  -- One person, one variant: a known visitor keeps it across sessions.
  select vs.visitor_id into subject_value from public.visitor_sessions vs
  where vs.widget_session_id = p_session_id and vs.organization_id = p_organization_id and vs.site_id = p_site_id;
  if found then subject_kind_value := 'visitor'; else subject_value := p_session_id; end if;

  bucket_value := private.experiment_bucket(target.assignment_salt, subject_kind_value, subject_value);
  select ranked.id into chosen from (
    select v.id, sum(v.weight) over (order by v.is_control desc, v.variant_key collate "C") as upper_bound
    from public.experiment_variants v where v.experiment_id = target.id
  ) ranked where bucket_value < ranked.upper_bound order by ranked.upper_bound limit 1;

  insert into public.experiment_assignments(experiment_id, organization_id, site_id, variant_id, subject_kind, subject_id, bucket)
  values (target.id, target.organization_id, target.site_id, chosen, subject_kind_value, subject_value, bucket_value)
  on conflict (experiment_id, subject_kind, subject_id) do nothing;
  select a.* into assignment from public.experiment_assignments a
  where a.experiment_id = target.id and a.subject_kind = subject_kind_value and a.subject_id = subject_value;

  insert into public.experiment_exposures(experiment_id, organization_id, assignment_id, variant_id, session_id)
  values (target.id, target.organization_id, assignment.id, assignment.variant_id, p_session_id)
  on conflict (experiment_id, session_id) do nothing;

  return query select v.id, v.variant_key, v.config, 'assigned'::text
    from public.experiment_variants v where v.id = assignment.variant_id;
end;
$$;

-- Attribution: conversions come only from authoritative ledgers, only for an
-- exposed session, only after its exposure and always to the assigned variant.
create function public.sync_experiment_conversions(p_experiment_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  target public.experiments;
  inserted integer := 0;
  n integer;
begin
  select * into target from public.experiments e where e.id = p_experiment_id;
  if target.id is null then raise exception 'experiment_not_found' using errcode = '42501'; end if;
  perform private.require_experiment_actor(target.organization_id, array['owner','admin','editor']);
  if target.status = 'draft' then return 0; end if;

  insert into public.experiment_conversions(experiment_id, organization_id, assignment_id, variant_id,
    metric, source, source_ref, occurred_at)
  select target.id, target.organization_id, x.assignment_id, x.variant_id,
    case a.event_type when 'lead' then 'qualified' when 'form' then 'completion' else 'booking' end,
    'analytics', a.id, a.occurred_at
  from public.analytics_events a
  join public.experiment_exposures x
    on x.experiment_id = target.id and x.session_id = a.session_id and a.occurred_at >= x.exposed_at
  where a.organization_id = target.organization_id and a.site_id = target.site_id
    and a.occurred_at <= coalesce(target.ended_at, 'infinity'::timestamptz)
    and ((a.event_type = 'lead' and a.properties -> 'qualified' = 'true'::jsonb)
      or (a.event_type = 'form' and a.properties ->> 'outcome' = 'completed')
      or a.event_type = 'booking')
  on conflict (experiment_id, metric, source_ref) do nothing;
  get diagnostics n = row_count;
  inserted := inserted + n;

  insert into public.experiment_conversions(experiment_id, organization_id, assignment_id, variant_id,
    metric, source, source_ref, value_minor, currency, occurred_at)
  select target.id, target.organization_id, x.assignment_id, x.variant_id,
    'revenue', 'crm', o.id, o.revenue_minor, o.currency, o.closed_at
  from public.crm_opportunities o
  join public.experiment_exposures x
    on x.experiment_id = target.id and x.session_id = o.session_id and o.closed_at >= x.exposed_at
  where o.organization_id = target.organization_id and o.site_id = target.site_id
    and o.outcome = 'won' and o.revenue_minor is not null and o.closed_at is not null
  on conflict (experiment_id, metric, source_ref) do nothing;
  get diagnostics n = row_count;
  return inserted + n;
end;
$$;

-- Aggregated per-variant counts for the report (RLS applies to the caller).
create function public.experiment_variant_stats(p_experiment_id uuid)
returns table (
  variant_id uuid, variant_key text, is_control boolean, assigned bigint, exposed bigint,
  qualified bigint, completion bigint, booking bigint, revenue jsonb
) language sql stable security invoker set search_path = '' as $$
  select v.id, v.variant_key, v.is_control,
    (select count(*) from public.experiment_assignments a where a.variant_id = v.id),
    (select count(distinct x.assignment_id) from public.experiment_exposures x where x.variant_id = v.id),
    (select count(distinct c.assignment_id) from public.experiment_conversions c where c.variant_id = v.id and c.metric = 'qualified'),
    (select count(distinct c.assignment_id) from public.experiment_conversions c where c.variant_id = v.id and c.metric = 'completion'),
    (select count(distinct c.assignment_id) from public.experiment_conversions c where c.variant_id = v.id and c.metric = 'booking'),
    coalesce((select jsonb_object_agg(r.currency, r.total) from (
      select c.currency, sum(c.value_minor) as total from public.experiment_conversions c
      where c.variant_id = v.id and c.metric = 'revenue' group by c.currency) r), '{}'::jsonb)
  from public.experiment_variants v
  where v.experiment_id = p_experiment_id
  order by v.is_control desc, v.variant_key collate "C"
$$;

revoke all on function public.create_experiment(uuid,uuid,text,text,text,text,jsonb,text,uuid,text[],integer) from public, anon;
grant execute on function public.create_experiment(uuid,uuid,text,text,text,text,jsonb,text,uuid,text[],integer) to authenticated, service_role;
revoke all on function public.start_experiment(uuid) from public, anon;
grant execute on function public.start_experiment(uuid) to authenticated, service_role;
revoke all on function public.set_experiment_paused(uuid,boolean,text) from public, anon;
grant execute on function public.set_experiment_paused(uuid,boolean,text) to authenticated, service_role;
revoke all on function public.rollback_experiment(uuid,text) from public, anon;
grant execute on function public.rollback_experiment(uuid,text) to authenticated, service_role;
revoke all on function public.approve_experiment_winner(uuid,uuid,text,boolean) from public, anon, service_role;
grant execute on function public.approve_experiment_winner(uuid,uuid,text,boolean) to authenticated;
revoke all on function public.assign_experiment_variant(uuid,uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.assign_experiment_variant(uuid,uuid,uuid,uuid) to service_role;
revoke all on function public.sync_experiment_conversions(uuid) from public, anon;
grant execute on function public.sync_experiment_conversions(uuid) to authenticated, service_role;
revoke all on function public.experiment_variant_stats(uuid) from public, anon;
grant execute on function public.experiment_variant_stats(uuid) to authenticated, service_role;

comment on table public.experiment_assignments is
  'Sticky assignment: bucket = first 32 bits of sha256(salt:kind:subject) mod 10000, variants ordered control first then key.';
