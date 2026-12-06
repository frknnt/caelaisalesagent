-- P5.1 tenant-safe CRM outcome, won/lost and revenue synchronization.

create table public.crm_lost_reasons (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  connector_config_id uuid references public.connector_configs(id) on delete restrict,
  connector_scope text generated always as (coalesce(connector_config_id::text, 'manual')) stored,
  external_code text not null check (external_code ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$'),
  label text not null check (char_length(label) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (organization_id, connector_scope, external_code),
  unique (id, organization_id)
);

create table public.crm_opportunities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  connector_config_id uuid references public.connector_configs(id) on delete restrict,
  connector_scope text generated always as (coalesce(connector_config_id::text, 'manual')) stored,
  external_id text not null check (char_length(external_id) between 1 and 240),
  qualification_id uuid references public.lead_qualifications(id) on delete restrict,
  lead_id uuid,
  session_id uuid,
  schema_version_id uuid references public.conversion_schema_versions(id) on delete set null,
  variant_key text check (variant_key is null or variant_key ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$'),
  current_stage_key text,
  current_stage_name text,
  outcome text check (outcome is null or outcome in ('open','won','lost','no_show')),
  lost_reason_id uuid,
  revenue_minor bigint check (revenue_minor is null or revenue_minor >= 0),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  opened_at timestamptz,
  closed_at timestamptz,
  canonical_stage_event_id uuid,
  canonical_outcome_event_id uuid,
  canonical_revenue_event_id uuid,
  sync_status text not null default 'never_synced'
    check (sync_status in ('never_synced','synced','manual_only','stale','error','conflict')),
  last_crm_sync_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, site_id) references public.sites(organization_id, id) on delete cascade,
  foreign key (lost_reason_id, organization_id) references public.crm_lost_reasons(id, organization_id),
  unique (organization_id, connector_scope, external_id),
  unique (id, organization_id)
);

create table public.crm_outcome_events (
  id uuid primary key,
  opportunity_id uuid not null,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  source text not null check (source in ('crm_webhook','crm_pull','manual')),
  precedence smallint not null check (precedence in (10,20,30)),
  event_kind text not null check (event_kind in ('stage','outcome','revenue','snapshot')),
  stage_key text check (stage_key is null or char_length(stage_key) between 1 and 120),
  stage_name text check (stage_name is null or char_length(stage_name) between 1 and 120),
  outcome text check (outcome is null or outcome in ('open','won','lost','no_show')),
  lost_reason_id uuid,
  revenue_minor bigint check (revenue_minor is null or revenue_minor >= 0),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  occurred_at timestamptz not null,
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  actor_user_id uuid references auth.users(id) on delete set null,
  manual_override boolean not null default false,
  ingested_at timestamptz not null default now(),
  foreign key (opportunity_id, organization_id)
    references public.crm_opportunities(id, organization_id) on delete restrict,
  foreign key (lost_reason_id, organization_id)
    references public.crm_lost_reasons(id, organization_id),
  check ((source = 'manual') = (actor_user_id is not null)),
  check ((manual_override = true) = (precedence = 30)),
  check ((revenue_minor is null) = (currency is null))
);

alter table public.crm_opportunities
  add foreign key (canonical_stage_event_id) references public.crm_outcome_events(id) deferrable initially deferred,
  add foreign key (canonical_outcome_event_id) references public.crm_outcome_events(id) deferrable initially deferred,
  add foreign key (canonical_revenue_event_id) references public.crm_outcome_events(id) deferrable initially deferred;

create table public.crm_conflicts (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  opportunity_id uuid not null references public.crm_opportunities(id) on delete restrict,
  winning_event_id uuid not null references public.crm_outcome_events(id) on delete restrict,
  losing_event_id uuid not null references public.crm_outcome_events(id) on delete restrict,
  field_scope text not null check (field_scope in ('stage','outcome','revenue')),
  resolution text not null check (resolution in ('source_precedence','newer_event','manual_override')),
  created_at timestamptz not null default now(),
  unique (winning_event_id, losing_event_id, field_scope)
);

create table public.crm_sync_states (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  connector_config_id uuid references public.connector_configs(id) on delete cascade,
  connector_scope text generated always as (coalesce(connector_config_id::text, 'manual')) stored,
  status text not null default 'never_synced'
    check (status in ('never_synced','syncing','synced','stale','error')),
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  last_event_at timestamptz,
  last_error_code text check (last_error_code is null or last_error_code ~ '^[A-Z0-9_]{3,64}$'),
  received_count bigint not null default 0 check (received_count >= 0),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, site_id) references public.sites(organization_id, id) on delete cascade,
  unique (organization_id, site_id, connector_scope)
);

create index crm_opportunities_report_idx on public.crm_opportunities
  (organization_id, closed_at, outcome, currency);
create index crm_opportunities_sync_idx on public.crm_opportunities
  (organization_id, sync_status, last_crm_sync_at);
create index crm_outcome_events_timeline_idx on public.crm_outcome_events
  (organization_id, opportunity_id, occurred_at, ingested_at);
create index crm_sync_states_status_idx on public.crm_sync_states
  (organization_id, status, updated_at);

insert into private.personal_data_inventory(table_name,category,erasure,note)
values ('crm_opportunities','lead','anonymize','Outcome and revenue retained; subject attribution links are cleared')
on conflict (table_name) do update set category=excluded.category,erasure=excluded.erasure,note=excluded.note;

create function private.anonymize_crm_attribution_on_subject_delete()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.crm_opportunities set
    qualification_id=case when qualification_id=old.id then null else qualification_id end,
    lead_id=case when lead_id=old.id then null else lead_id end,
    session_id=case when session_id=old.id then null else session_id end,
    updated_at=now()
  where organization_id=old.organization_id
    and (qualification_id=old.id or lead_id=old.id or session_id=old.id);
  return old;
end;
$$;

create trigger crm_anonymize_qualification_before_delete before delete on public.lead_qualifications
for each row execute function private.anonymize_crm_attribution_on_subject_delete();
create trigger crm_anonymize_conversion_session_before_delete before delete on public.conversion_sessions
for each row execute function private.anonymize_crm_attribution_on_subject_delete();
create trigger crm_anonymize_conversation_before_delete before delete on public.conversations
for each row execute function private.anonymize_crm_attribution_on_subject_delete();
create trigger crm_anonymize_widget_session_before_delete before delete on public.widget_sessions
for each row execute function private.anonymize_crm_attribution_on_subject_delete();

revoke all on function private.anonymize_crm_attribution_on_subject_delete() from public,anon,authenticated;

alter table public.crm_lost_reasons enable row level security;
alter table public.crm_opportunities enable row level security;
alter table public.crm_outcome_events enable row level security;
alter table public.crm_conflicts enable row level security;
alter table public.crm_sync_states enable row level security;

revoke all on table public.crm_lost_reasons, public.crm_opportunities,
  public.crm_outcome_events, public.crm_conflicts, public.crm_sync_states
  from public, anon, authenticated;
grant select on table public.crm_lost_reasons, public.crm_opportunities,
  public.crm_outcome_events, public.crm_conflicts, public.crm_sync_states
  to authenticated, service_role;
grant all on table public.crm_lost_reasons, public.crm_opportunities,
  public.crm_outcome_events, public.crm_conflicts, public.crm_sync_states
  to service_role;

create policy crm_lost_reasons_member_select on public.crm_lost_reasons
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner','admin','editor','sales','viewer']
)));
create policy crm_opportunities_member_select on public.crm_opportunities
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner','admin','editor','sales','viewer']
)));
create policy crm_outcome_events_member_select on public.crm_outcome_events
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner','admin','editor','sales','viewer']
)));
create policy crm_conflicts_member_select on public.crm_conflicts
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner','admin','editor','sales','viewer']
)));
create policy crm_sync_states_member_select on public.crm_sync_states
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner','admin','editor','sales','viewer']
)));

create function private.crm_event_wins(p_candidate public.crm_outcome_events, p_current public.crm_outcome_events)
returns boolean language sql immutable set search_path = '' as $$
  select p_current.id is null
    or p_candidate.precedence > p_current.precedence
    or (p_candidate.precedence = p_current.precedence and p_candidate.occurred_at > p_current.occurred_at)
    or (p_candidate.precedence = p_current.precedence and p_candidate.occurred_at = p_current.occurred_at
      and p_candidate.id::text > p_current.id::text)
$$;

create function private.record_crm_candidate(
  p_event_id uuid, p_organization_id uuid, p_site_id uuid, p_connector_config_id uuid,
  p_external_id text, p_qualification_id uuid, p_lead_id uuid, p_session_id uuid,
  p_schema_version_id uuid, p_variant_key text, p_source text, p_manual_override boolean,
  p_event_kind text, p_stage_key text, p_stage_name text, p_outcome text,
  p_lost_reason_code text, p_lost_reason_label text, p_revenue_minor bigint,
  p_currency text, p_occurred_at timestamptz, p_actor_user_id uuid
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  target public.crm_opportunities;
  candidate public.crm_outcome_events;
  current_event public.crm_outcome_events;
  canonical_hash text;
  existing_hash text;
  reason_id uuid;
  candidate_precedence smallint;
  field_name text;
  candidate_wins boolean;
  resolution text;
begin
  if p_source not in ('crm_webhook','crm_pull','manual')
    or p_event_kind not in ('stage','outcome','revenue','snapshot')
    or p_occurred_at > now() + interval '5 minutes'
    or p_occurred_at < now() - interval '10 years'
    or char_length(p_external_id) not between 1 and 240
    or (p_outcome is not null and p_outcome not in ('open','won','lost','no_show'))
    or (p_revenue_minor is null) <> (p_currency is null)
    or (p_currency is not null and p_currency !~ '^[A-Z]{3}$')
    or (p_source = 'manual') <> (p_actor_user_id is not null)
  then raise exception 'crm_event_invalid' using errcode = '22023'; end if;
  if not exists (select 1 from public.sites s where s.id=p_site_id and s.organization_id=p_organization_id)
    or (p_connector_config_id is not null and not exists (
      select 1 from public.connector_configs c where c.id=p_connector_config_id
        and c.organization_id=p_organization_id and (c.site_id is null or c.site_id=p_site_id)
    ))
    or (p_qualification_id is not null and not exists (
      select 1 from public.lead_qualifications q where q.id=p_qualification_id
        and q.organization_id=p_organization_id and q.site_id=p_site_id
    ))
  then raise exception 'crm_tenant_denied' using errcode = '42501'; end if;

  if p_lost_reason_code is not null then
    insert into public.crm_lost_reasons(organization_id,connector_config_id,external_code,label)
    values(p_organization_id,p_connector_config_id,p_lost_reason_code,left(coalesce(nullif(trim(p_lost_reason_label),''),p_lost_reason_code),120))
    on conflict (organization_id,connector_scope,external_code)
    do update set label=excluded.label returning id into reason_id;
  end if;
  candidate_precedence := case when p_source='manual' and p_manual_override then 30 when p_source='manual' then 10 else 20 end;
  canonical_hash := encode(extensions.digest(convert_to(jsonb_strip_nulls(jsonb_build_object(
    'organizationId',p_organization_id,'siteId',p_site_id,'connectorConfigId',p_connector_config_id,
    'externalId',p_external_id,'qualificationId',p_qualification_id,'leadId',p_lead_id,
    'sessionId',p_session_id,'schemaVersionId',p_schema_version_id,'variantKey',p_variant_key,
    'source',p_source,'manualOverride',p_manual_override,'kind',p_event_kind,
    'stageKey',p_stage_key,'stageName',p_stage_name,'outcome',p_outcome,
    'lostReasonCode',p_lost_reason_code,'revenueMinor',p_revenue_minor,
    'currency',p_currency,'occurredAt',p_occurred_at
  ))::text,'utf8'),'sha256'),'hex');

  select payload_hash into existing_hash from public.crm_outcome_events where id=p_event_id;
  if found then
    if existing_hash <> canonical_hash then raise exception 'crm_event_idempotency_conflict' using errcode='40001'; end if;
    return false;
  end if;

  insert into public.crm_opportunities(
    organization_id,site_id,connector_config_id,external_id,qualification_id,lead_id,
    session_id,schema_version_id,variant_key,opened_at,sync_status,last_crm_sync_at
  ) values (
    p_organization_id,p_site_id,p_connector_config_id,p_external_id,p_qualification_id,p_lead_id,
    p_session_id,p_schema_version_id,p_variant_key,p_occurred_at,
    case when p_source='manual' then 'manual_only' else 'synced' end,
    case when p_source='manual' then null else now() end
  ) on conflict (organization_id,connector_scope,external_id) do update set
    qualification_id=coalesce(public.crm_opportunities.qualification_id,excluded.qualification_id),
    lead_id=coalesce(public.crm_opportunities.lead_id,excluded.lead_id),
    session_id=coalesce(public.crm_opportunities.session_id,excluded.session_id),
    schema_version_id=coalesce(public.crm_opportunities.schema_version_id,excluded.schema_version_id),
    variant_key=coalesce(public.crm_opportunities.variant_key,excluded.variant_key),
    sync_status=case when p_source='manual' then public.crm_opportunities.sync_status else 'synced' end,
    last_crm_sync_at=case when p_source='manual' then public.crm_opportunities.last_crm_sync_at else now() end,
    updated_at=now()
  returning * into target;

  insert into public.crm_outcome_events(
    id,opportunity_id,organization_id,source,precedence,event_kind,stage_key,stage_name,
    outcome,lost_reason_id,revenue_minor,currency,occurred_at,payload_hash,actor_user_id,manual_override
  ) values (
    p_event_id,target.id,p_organization_id,p_source,candidate_precedence,p_event_kind,p_stage_key,p_stage_name,
    p_outcome,reason_id,p_revenue_minor,p_currency,p_occurred_at,canonical_hash,p_actor_user_id,p_manual_override
  ) returning * into candidate;

  foreach field_name in array array['stage','outcome','revenue'] loop
    if (field_name='stage' and p_stage_key is null)
      or (field_name='outcome' and p_outcome is null)
      or (field_name='revenue' and p_revenue_minor is null) then continue; end if;
    if field_name='stage' then select e.* into current_event from public.crm_outcome_events e where e.id=target.canonical_stage_event_id;
    elsif field_name='outcome' then select e.* into current_event from public.crm_outcome_events e where e.id=target.canonical_outcome_event_id;
    else select e.* into current_event from public.crm_outcome_events e where e.id=target.canonical_revenue_event_id; end if;
    candidate_wins := private.crm_event_wins(candidate,current_event);
    if current_event.id is not null and (
      (field_name='stage' and (current_event.stage_key,current_event.stage_name) is distinct from (candidate.stage_key,candidate.stage_name))
      or (field_name='outcome' and (current_event.outcome,current_event.lost_reason_id) is distinct from (candidate.outcome,candidate.lost_reason_id))
      or (field_name='revenue' and (current_event.revenue_minor,current_event.currency) is distinct from (candidate.revenue_minor,candidate.currency))
    ) then
      resolution := case when candidate.precedence<>current_event.precedence then
        case when greatest(candidate.precedence,current_event.precedence)=30 then 'manual_override' else 'source_precedence' end
        else 'newer_event' end;
      insert into public.crm_conflicts(organization_id,opportunity_id,winning_event_id,losing_event_id,field_scope,resolution)
      values(p_organization_id,target.id,case when candidate_wins then candidate.id else current_event.id end,
        case when candidate_wins then current_event.id else candidate.id end,field_name,resolution)
      on conflict do nothing;
    end if;
    if candidate_wins then
      if field_name='stage' then update public.crm_opportunities set canonical_stage_event_id=candidate.id,
        current_stage_key=candidate.stage_key,current_stage_name=candidate.stage_name,updated_at=now() where id=target.id;
      elsif field_name='outcome' then update public.crm_opportunities set canonical_outcome_event_id=candidate.id,
        outcome=candidate.outcome,lost_reason_id=candidate.lost_reason_id,
        closed_at=case when candidate.outcome in ('won','lost','no_show') then candidate.occurred_at else null end,
        updated_at=now() where id=target.id;
      else update public.crm_opportunities set canonical_revenue_event_id=candidate.id,
        revenue_minor=candidate.revenue_minor,currency=candidate.currency,updated_at=now() where id=target.id;
      end if;
    end if;
  end loop;
  if p_source <> 'manual' then
    insert into public.crm_sync_states(organization_id,site_id,connector_config_id,status,last_attempt_at,last_success_at,last_event_at,received_count)
    values(p_organization_id,p_site_id,p_connector_config_id,'synced',now(),now(),p_occurred_at,1)
    on conflict (organization_id,site_id,connector_scope) do update set status='synced',last_attempt_at=now(),
      last_success_at=now(),last_event_at=greatest(public.crm_sync_states.last_event_at,excluded.last_event_at),
      last_error_code=null,received_count=public.crm_sync_states.received_count+1,updated_at=now();
  end if;
  return true;
end;
$$;

create function public.record_crm_outcome(
  p_event_id uuid, p_organization_id uuid, p_site_id uuid, p_connector_config_id uuid,
  p_external_id text, p_qualification_id uuid default null, p_lead_id uuid default null,
  p_session_id uuid default null, p_schema_version_id uuid default null, p_variant_key text default null,
  p_source text default 'crm_webhook', p_event_kind text default 'snapshot',
  p_stage_key text default null, p_stage_name text default null, p_outcome text default null,
  p_lost_reason_code text default null, p_lost_reason_label text default null,
  p_revenue_minor bigint default null, p_currency text default null, p_occurred_at timestamptz default now()
) returns boolean language sql security definer set search_path = '' as $$
  select private.record_crm_candidate(p_event_id,p_organization_id,p_site_id,p_connector_config_id,
    p_external_id,p_qualification_id,p_lead_id,p_session_id,p_schema_version_id,p_variant_key,
    p_source,false,p_event_kind,p_stage_key,p_stage_name,p_outcome,p_lost_reason_code,
    p_lost_reason_label,p_revenue_minor,p_currency,p_occurred_at,null)
$$;

create function public.record_manual_crm_outcome(
  p_event_id uuid, p_opportunity_id uuid, p_event_kind text,
  p_stage_key text default null, p_stage_name text default null, p_outcome text default null,
  p_lost_reason_code text default null, p_lost_reason_label text default null,
  p_revenue_minor bigint default null, p_currency text default null,
  p_occurred_at timestamptz default now(), p_override boolean default false
) returns boolean language plpgsql security definer set search_path = '' as $$
declare target public.crm_opportunities;
begin
  select * into target from public.crm_opportunities where id=p_opportunity_id;
  if target.id is null or not (select private.has_organization_role(target.organization_id,array['owner','admin','sales']))
    then raise exception 'crm_manual_permission_denied' using errcode='42501'; end if;
  if p_override and not (select private.has_organization_role(target.organization_id,array['owner','admin']))
    then raise exception 'crm_override_permission_denied' using errcode='42501'; end if;
  return private.record_crm_candidate(p_event_id,target.organization_id,target.site_id,target.connector_config_id,
    target.external_id,target.qualification_id,target.lead_id,target.session_id,target.schema_version_id,target.variant_key,
    'manual',p_override,p_event_kind,p_stage_key,p_stage_name,p_outcome,p_lost_reason_code,
    p_lost_reason_label,p_revenue_minor,p_currency,p_occurred_at,auth.uid());
end;
$$;

revoke all on function public.record_crm_outcome(uuid,uuid,uuid,uuid,text,uuid,uuid,uuid,uuid,text,text,text,text,text,text,text,text,bigint,text,timestamptz)
  from public,anon,authenticated;
grant execute on function public.record_crm_outcome(uuid,uuid,uuid,uuid,text,uuid,uuid,uuid,uuid,text,text,text,text,text,text,text,text,bigint,text,timestamptz)
  to service_role;
revoke all on function public.record_manual_crm_outcome(uuid,uuid,text,text,text,text,text,text,bigint,text,timestamptz,boolean)
  from public,anon,service_role;
grant execute on function public.record_manual_crm_outcome(uuid,uuid,text,text,text,text,text,text,bigint,text,timestamptz,boolean)
  to authenticated;

comment on table public.crm_outcome_events is
  'Immutable CRM/manual candidate ledger. Canonical fields use precedence 30 manual override > 20 CRM > 10 ordinary manual, then occurred_at and UUID.';

-- Private helpers stay callable only through the guarded public entry points.
revoke all on function private.crm_event_wins(public.crm_outcome_events, public.crm_outcome_events)
  from public, anon, authenticated;
revoke all on function private.record_crm_candidate(uuid,uuid,uuid,uuid,text,uuid,uuid,uuid,uuid,text,text,boolean,text,text,text,text,text,text,bigint,text,timestamptz,uuid)
  from public, anon, authenticated, service_role;
