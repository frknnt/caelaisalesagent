-- P2.7 reliable calendar, signed webhook and generic CRM delivery.
-- Secrets are encrypted by Supabase Vault; public tables only retain the UUID.
create extension if not exists supabase_vault with schema vault;

create table public.connector_configs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  site_id uuid references public.sites (id) on delete cascade,
  kind text not null check (kind in ('generic_crm', 'calendar', 'webhook')),
  name text not null check (char_length(name) between 1 and 80),
  endpoint_url text not null check (
    char_length(endpoint_url) between 12 and 2048
    and endpoint_url ~ '^https://'
      or endpoint_url ~ '^http://(127\\.0\\.0\\.1|localhost)(:[0-9]+)?(/|$)'
  ),
  mapping jsonb not null default '{"fields":{},"required":[]}'::jsonb
    check (jsonb_typeof(mapping) = 'object'),
  vault_secret_id uuid not null unique,
  token_expires_at timestamptz,
  enabled boolean not null default true,
  version integer not null default 1 check (version > 0),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, kind, name),
  foreign key (organization_id, site_id)
    references public.sites (organization_id, id) on delete cascade
);

create table public.connector_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  connector_config_id uuid not null references public.connector_configs (id) on delete restrict,
  qualification_id uuid not null references public.lead_qualifications (id) on delete restrict,
  route_decision_id uuid references public.lead_route_decisions (id) on delete restrict,
  operation text not null check (operation in ('crm_upsert', 'calendar_booking', 'webhook_delivery')),
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'retry_wait', 'dead_letter', 'completed')),
  idempotency_key text not null check (char_length(idempotency_key) between 16 and 160),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  attempt_count integer not null default 0 check (attempt_count between 0 and 100),
  max_attempts integer not null default 5 check (max_attempts between 1 and 10),
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  last_error_code text check (last_error_code is null or last_error_code ~ '^[A-Z0-9_]{3,64}$'),
  external_id text check (external_id is null or char_length(external_id) between 1 and 240),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, connector_config_id, operation, idempotency_key)
);

create index connector_jobs_claim_idx on public.connector_jobs
  (status, next_attempt_at, created_at)
  where status in ('pending', 'retry_wait', 'processing');
create index connector_jobs_qualification_idx on public.connector_jobs
  (qualification_id, created_at desc);

create table public.connector_runs (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations (id) on delete restrict,
  job_id uuid not null references public.connector_jobs (id) on delete restrict,
  attempt integer not null check (attempt > 0),
  outcome text not null check (outcome in ('completed', 'retry_wait', 'dead_letter')),
  response_status integer check (response_status is null or response_status between 100 and 599),
  error_code text check (error_code is null or error_code ~ '^[A-Z0-9_]{3,64}$'),
  external_id text check (external_id is null or char_length(external_id) between 1 and 240),
  duration_ms integer not null check (duration_ms between 0 and 120000),
  created_at timestamptz not null default now(),
  unique (job_id, attempt)
);

create table public.external_lead_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  connector_config_id uuid not null references public.connector_configs (id) on delete restrict,
  qualification_id uuid not null references public.lead_qualifications (id) on delete restrict,
  target_kind text not null check (target_kind in ('generic_crm', 'webhook')),
  external_id text not null check (char_length(external_id) between 1 and 240),
  source text not null check (char_length(source) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (connector_config_id, qualification_id, target_kind),
  unique (connector_config_id, external_id)
);

create table public.external_appointments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  connector_config_id uuid not null references public.connector_configs (id) on delete restrict,
  qualification_id uuid not null references public.lead_qualifications (id) on delete restrict,
  job_id uuid not null unique references public.connector_jobs (id) on delete restrict,
  slot_id text not null check (char_length(slot_id) between 1 and 160),
  starts_at timestamptz not null,
  external_id text not null check (char_length(external_id) between 1 and 240),
  status text not null default 'booked' check (status in ('booked', 'cancelled')),
  created_at timestamptz not null default now(),
  unique (connector_config_id, qualification_id),
  unique (connector_config_id, slot_id),
  unique (connector_config_id, external_id)
);

alter table public.connector_configs enable row level security;
alter table public.connector_jobs enable row level security;
alter table public.connector_runs enable row level security;
alter table public.external_lead_links enable row level security;
alter table public.external_appointments enable row level security;

revoke all on table public.connector_configs, public.connector_jobs,
  public.connector_runs, public.external_lead_links, public.external_appointments
  from public, anon, authenticated;
grant select on table public.connector_configs, public.connector_jobs,
  public.connector_runs, public.external_lead_links, public.external_appointments
  to authenticated;
grant all on table public.connector_configs, public.connector_jobs,
  public.connector_runs, public.external_lead_links, public.external_appointments
  to service_role;

create policy connector_configs_member_select on public.connector_configs
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner', 'admin', 'sales']
)));
create policy connector_jobs_member_select on public.connector_jobs
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner', 'admin', 'sales']
)));
create policy connector_runs_member_select on public.connector_runs
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner', 'admin', 'sales']
)));
create policy external_lead_links_member_select on public.external_lead_links
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner', 'admin', 'sales']
)));
create policy external_appointments_member_select on public.external_appointments
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner', 'admin', 'sales']
)));

create function public.configure_connector(
  p_organization_id uuid,
  p_kind text,
  p_name text,
  p_endpoint_url text,
  p_mapping jsonb,
  p_secret text,
  p_token_expires_at timestamptz default null,
  p_enabled boolean default true,
  p_config_id uuid default null,
  p_site_id uuid default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_id uuid := coalesce(p_config_id, gen_random_uuid());
  current_row public.connector_configs;
  secret_id uuid;
  endpoint_url text := btrim(p_endpoint_url);
begin
  if not (select private.has_organization_role(p_organization_id, array['owner', 'admin'])) then
    raise exception 'connector_permission_denied' using errcode = '42501';
  end if;
  if p_kind not in ('generic_crm', 'calendar', 'webhook')
    or char_length(btrim(p_name)) not between 1 and 80
    or jsonb_typeof(p_mapping) <> 'object'
    or char_length(endpoint_url) not between 12 and 2048
    or not (endpoint_url ~ '^https://' or endpoint_url ~ '^http://(127\\.0\\.0\\.1|localhost)(:[0-9]+)?(/|$)')
  then
    raise exception 'connector_invalid' using errcode = '22023';
  end if;
  if p_site_id is not null and not exists (
    select 1 from public.sites where id = p_site_id and organization_id = p_organization_id
  ) then
    raise exception 'connector_site_invalid' using errcode = '23503';
  end if;

  if p_config_id is not null then
    select * into current_row from public.connector_configs
      where id = p_config_id and organization_id = p_organization_id for update;
    if current_row.id is null then
      raise exception 'connector_not_found' using errcode = 'P0002';
    end if;
    secret_id := current_row.vault_secret_id;
    if nullif(p_secret, '') is not null then
      perform vault.update_secret(
        secret_id,
        p_secret,
        'cael_connector_' || target_id::text,
        'Cael connector secret; never expose through Data API'
      );
    end if;
    update public.connector_configs set
      site_id = p_site_id,
      kind = p_kind,
      name = btrim(p_name),
      endpoint_url = endpoint_url,
      mapping = p_mapping,
      token_expires_at = p_token_expires_at,
      enabled = p_enabled,
      version = version + 1,
      updated_at = now()
    where id = target_id;
  else
    if char_length(p_secret) < 24 then
      raise exception 'connector_secret_too_short' using errcode = '22023';
    end if;
    secret_id := vault.create_secret(
      p_secret,
      'cael_connector_' || target_id::text,
      'Cael connector secret; never expose through Data API'
    );
    insert into public.connector_configs(
      id, organization_id, site_id, kind, name, endpoint_url, mapping,
      vault_secret_id, token_expires_at, enabled, created_by
    ) values (
      target_id, p_organization_id, p_site_id, p_kind, btrim(p_name), endpoint_url,
      p_mapping, secret_id, p_token_expires_at, p_enabled, auth.uid()
    );
  end if;
  return target_id;
end;
$$;

create function private.enqueue_qualified_lead_jobs(
  p_qualification public.lead_qualifications,
  p_decision public.lead_route_decisions
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  payload jsonb;
begin
  select jsonb_build_object(
    'event', 'lead.routed.v1',
    'lead', coalesce(c.lead_context, '{}'::jsonb),
    'dossier', p_qualification.dossier,
    'source', coalesce(p_qualification.dossier -> 'source', 'null'::jsonb),
    'qualification', jsonb_build_object(
      'id', p_qualification.id,
      'score', p_qualification.score,
      'band', p_qualification.band,
      'reasonCodes', p_qualification.reason_codes,
      'evidence', p_qualification.evidence
    ),
    'route', p_decision.route
  ) into payload
  from public.conversations c where c.id = p_qualification.conversation_id;

  insert into public.connector_jobs(
    organization_id, connector_config_id, qualification_id, route_decision_id,
    operation, idempotency_key, payload, payload_hash
  )
  select
    p_qualification.organization_id,
    cfg.id,
    p_qualification.id,
    p_decision.id,
    case cfg.kind when 'generic_crm' then 'crm_upsert' else 'webhook_delivery' end,
    p_decision.id::text || ':' || cfg.id::text,
    payload,
    encode(extensions.digest(payload::text, 'sha256'), 'hex')
  from public.connector_configs cfg
  where cfg.organization_id = p_qualification.organization_id
    and cfg.enabled
    and cfg.kind in ('generic_crm', 'webhook')
    and (cfg.site_id is null or cfg.site_id = p_qualification.site_id)
  on conflict (organization_id, connector_config_id, operation, idempotency_key)
    do nothing;
end;
$$;

create or replace function public.route_qualified_lead(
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
  existing public.lead_route_decisions;
  decision public.lead_route_decisions;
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
  select * into existing from public.lead_route_decisions
    where qualification_id = target.id and idempotency_key = p_idempotency_key;
  if existing.id is not null then
    if existing.route <> p_route then
      raise exception 'route_idempotency_conflict' using errcode = '40001';
    end if;
    perform private.enqueue_qualified_lead_jobs(target, existing);
    return existing.id;
  end if;
  insert into public.lead_route_decisions(
    organization_id, site_id, qualification_id, route, idempotency_key, requested_by
  ) values (
    target.organization_id, target.site_id, target.id, p_route, p_idempotency_key, auth.uid()
  ) returning * into decision;
  perform private.enqueue_qualified_lead_jobs(target, decision);
  return decision.id;
end;
$$;

create function public.enqueue_calendar_booking(
  p_qualification_id uuid,
  p_connector_config_id uuid,
  p_slot_id text,
  p_starts_at timestamptz,
  p_idempotency_key text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  qualification public.lead_qualifications;
  config public.connector_configs;
  job_id uuid;
  payload jsonb;
begin
  select * into qualification from public.lead_qualifications where id = p_qualification_id;
  if qualification.id is null or not (select private.has_organization_role(
    qualification.organization_id, array['owner', 'admin', 'sales']
  )) then
    raise exception 'booking_permission_denied' using errcode = '42501';
  end if;
  select * into config from public.connector_configs
    where id = p_connector_config_id and organization_id = qualification.organization_id
      and kind = 'calendar' and enabled;
  if config.id is null
    or char_length(p_slot_id) not between 1 and 160
    or p_starts_at <= now()
    or char_length(p_idempotency_key) not between 16 and 160
  then
    raise exception 'booking_invalid' using errcode = '22023';
  end if;
  payload := jsonb_build_object(
    'event', 'appointment.requested.v1',
    'qualificationId', qualification.id,
    'dossier', qualification.dossier,
    'source', coalesce(qualification.dossier -> 'source', 'null'::jsonb),
    'slot', jsonb_build_object('id', p_slot_id, 'startsAt', p_starts_at)
  );
  insert into public.connector_jobs(
    organization_id, connector_config_id, qualification_id, operation,
    idempotency_key, payload, payload_hash
  ) values (
    qualification.organization_id, config.id, qualification.id, 'calendar_booking',
    p_idempotency_key, payload, encode(extensions.digest(payload::text, 'sha256'), 'hex')
  ) on conflict (organization_id, connector_config_id, operation, idempotency_key)
    do update set idempotency_key = public.connector_jobs.idempotency_key
  returning id into job_id;
  return job_id;
end;
$$;

create function public.claim_connector_jobs(p_limit integer default 20)
returns setof public.connector_jobs
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with candidates as (
    select id from public.connector_jobs
    where (
      status in ('pending', 'retry_wait') and next_attempt_at <= now()
    ) or (
      status = 'processing' and locked_at < now() - interval '5 minutes'
    )
    order by created_at
    for update skip locked
    limit greatest(1, least(p_limit, 100))
  )
  update public.connector_jobs jobs set
    status = 'processing',
    locked_at = now(),
    attempt_count = jobs.attempt_count + 1,
    updated_at = now()
  from candidates where jobs.id = candidates.id
  returning jobs.*;
end;
$$;

create function public.get_connector_runtime(p_connector_config_id uuid)
returns table (
  id uuid,
  organization_id uuid,
  kind text,
  endpoint_url text,
  mapping jsonb,
  token_expires_at timestamptz,
  secret text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  select cfg.id, cfg.organization_id, cfg.kind, cfg.endpoint_url, cfg.mapping,
    cfg.token_expires_at, secrets.decrypted_secret
  from public.connector_configs cfg
  join vault.decrypted_secrets secrets on secrets.id = cfg.vault_secret_id
  where cfg.id = p_connector_config_id and cfg.enabled;
end;
$$;

create function public.complete_connector_job(
  p_job_id uuid,
  p_external_id text,
  p_response_status integer,
  p_duration_ms integer
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  job public.connector_jobs;
  config public.connector_configs;
  slot_id text;
  starts_at timestamptz;
  source_value text;
begin
  select * into job from public.connector_jobs where id = p_job_id for update;
  if job.id is null then return false; end if;
  if job.status = 'completed' then return true; end if;
  if job.status <> 'processing' or char_length(p_external_id) not between 1 and 240 then
    raise exception 'connector_job_state_invalid' using errcode = '40001';
  end if;
  select * into config from public.connector_configs where id = job.connector_config_id;
  update public.connector_jobs set
    status = 'completed', external_id = p_external_id, completed_at = now(),
    locked_at = null, last_error_code = null, updated_at = now()
  where id = job.id;
  insert into public.connector_runs(
    organization_id, job_id, attempt, outcome, response_status, external_id, duration_ms
  ) values (
    job.organization_id, job.id, job.attempt_count, 'completed',
    p_response_status, p_external_id, greatest(0, least(p_duration_ms, 120000))
  ) on conflict (job_id, attempt) do nothing;

  if job.operation = 'calendar_booking' then
    slot_id := job.payload #>> '{slot,id}';
    starts_at := (job.payload #>> '{slot,startsAt}')::timestamptz;
    insert into public.external_appointments(
      organization_id, connector_config_id, qualification_id, job_id,
      slot_id, starts_at, external_id
    ) values (
      job.organization_id, job.connector_config_id, job.qualification_id,
      job.id, slot_id, starts_at, p_external_id
    ) on conflict (connector_config_id, qualification_id)
      do update set external_id = public.external_appointments.external_id;
  else
    source_value := coalesce(job.payload ->> 'source', 'unknown');
    insert into public.external_lead_links(
      organization_id, connector_config_id, qualification_id,
      target_kind, external_id, source
    ) values (
      job.organization_id, job.connector_config_id, job.qualification_id,
      config.kind, p_external_id, left(source_value, 120)
    ) on conflict (connector_config_id, qualification_id, target_kind)
      do update set external_id = public.external_lead_links.external_id;
  end if;
  return true;
end;
$$;

create function public.fail_connector_job(
  p_job_id uuid,
  p_error_code text,
  p_retryable boolean,
  p_response_status integer,
  p_duration_ms integer
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  job public.connector_jobs;
  next_status text;
  delay_seconds integer;
begin
  if p_error_code !~ '^[A-Z0-9_]{3,64}$' then
    raise exception 'connector_error_code_invalid' using errcode = '22023';
  end if;
  select * into job from public.connector_jobs where id = p_job_id for update;
  if job.id is null then return 'missing'; end if;
  if job.status = 'completed' then return 'completed'; end if;
  if job.status <> 'processing' then
    raise exception 'connector_job_state_invalid' using errcode = '40001';
  end if;
  next_status := case
    when p_retryable and job.attempt_count < job.max_attempts then 'retry_wait'
    else 'dead_letter'
  end;
  delay_seconds := least(1800, 30 * (2 ^ greatest(0, job.attempt_count - 1))::integer);
  update public.connector_jobs set
    status = next_status,
    locked_at = null,
    last_error_code = p_error_code,
    next_attempt_at = case when next_status = 'retry_wait'
      then now() + make_interval(secs => delay_seconds) else next_attempt_at end,
    updated_at = now()
  where id = job.id;
  insert into public.connector_runs(
    organization_id, job_id, attempt, outcome, response_status, error_code, duration_ms
  ) values (
    job.organization_id, job.id, job.attempt_count, next_status,
    p_response_status, p_error_code, greatest(0, least(p_duration_ms, 120000))
  ) on conflict (job_id, attempt) do nothing;
  return next_status;
end;
$$;

create function public.retry_connector_job(p_job_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  job public.connector_jobs;
begin
  select * into job from public.connector_jobs where id = p_job_id for update;
  if job.id is null or not (select private.has_organization_role(
    job.organization_id, array['owner', 'admin', 'sales']
  )) then
    raise exception 'connector_retry_permission_denied' using errcode = '42501';
  end if;
  if job.status not in ('retry_wait', 'dead_letter') then
    raise exception 'connector_retry_not_allowed' using errcode = '40001';
  end if;
  update public.connector_jobs set
    status = 'pending', next_attempt_at = now(), locked_at = null,
    last_error_code = null, updated_at = now()
  where id = job.id;
  return true;
end;
$$;

revoke all on function public.configure_connector(uuid, text, text, text, jsonb, text, timestamptz, boolean, uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function private.enqueue_qualified_lead_jobs(public.lead_qualifications, public.lead_route_decisions)
  from public, anon, authenticated, service_role;
revoke all on function public.enqueue_calendar_booking(uuid, uuid, text, timestamptz, text)
  from public, anon, authenticated, service_role;
revoke all on function public.claim_connector_jobs(integer)
  from public, anon, authenticated, service_role;
revoke all on function public.get_connector_runtime(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.complete_connector_job(uuid, text, integer, integer)
  from public, anon, authenticated, service_role;
revoke all on function public.fail_connector_job(uuid, text, boolean, integer, integer)
  from public, anon, authenticated, service_role;
revoke all on function public.retry_connector_job(uuid)
  from public, anon, authenticated, service_role;

grant execute on function public.configure_connector(uuid, text, text, text, jsonb, text, timestamptz, boolean, uuid, uuid)
  to authenticated;
grant execute on function public.enqueue_calendar_booking(uuid, uuid, text, timestamptz, text)
  to authenticated;
grant execute on function public.retry_connector_job(uuid) to authenticated;
grant execute on function public.claim_connector_jobs(integer) to service_role;
grant execute on function public.get_connector_runtime(uuid) to service_role;
grant execute on function public.complete_connector_job(uuid, text, integer, integer) to service_role;
grant execute on function public.fail_connector_job(uuid, text, boolean, integer, integer) to service_role;

comment on column public.connector_configs.vault_secret_id is
  'Opaque Supabase Vault UUID. Decrypted values are service-role worker only.';
comment on table public.connector_runs is
  'Append-only connector attempt ledger; never stores payloads, PII or secrets.';
