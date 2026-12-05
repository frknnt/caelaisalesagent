-- P3.2 tenant-safe analytics event ledger and idempotent ingestion.

create table public.analytics_events (
  id uuid primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  event_type text not null check (event_type in (
    'view','open','message','field','form','result','lead','route','booking','handoff'
  )),
  session_id uuid not null,
  lead_id uuid,
  surface text not null check (surface in ('chat','inline','modal','standalone','page')),
  campaign text check (campaign is null or campaign ~ '^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$'),
  field_key text check (field_key is null or field_key ~ '^[a-z][a-z0-9_-]{0,63}$'),
  properties jsonb not null default '{}'::jsonb check (jsonb_typeof(properties) = 'object'),
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  occurred_at timestamptz not null,
  recorded_at timestamptz not null default now(),
  foreign key (organization_id, site_id)
    references public.sites(organization_id, id) on delete cascade
);

create index analytics_events_tenant_time_idx
  on public.analytics_events(organization_id, occurred_at desc, id);
create index analytics_events_site_session_idx
  on public.analytics_events(organization_id, site_id, session_id, occurred_at, id);
create index analytics_events_lead_idx
  on public.analytics_events(organization_id, lead_id, occurred_at) where lead_id is not null;
create index analytics_events_funnel_idx
  on public.analytics_events(organization_id, site_id, event_type, occurred_at);

alter table public.analytics_events enable row level security;
revoke all on public.analytics_events from public, anon, authenticated;
grant select on public.analytics_events to authenticated, service_role;
grant insert on public.analytics_events to service_role;

create policy analytics_events_member_select on public.analytics_events
for select to authenticated using ((select private.has_organization_role(
  organization_id, array['owner','admin','editor','sales','viewer']
)));

create function private.assert_analytics_properties(p_properties jsonb)
returns void language plpgsql immutable set search_path = '' as $$
declare
  k text;
  v jsonb;
  text_value text;
begin
  if jsonb_typeof(p_properties) <> 'object'
    or (select count(*) from jsonb_object_keys(p_properties)) > 8 then
    raise exception 'analytics_properties_invalid' using errcode = '22023';
  end if;
  for k, v in select key, value from jsonb_each(p_properties) loop
    if k not in ('step','outcome','reason_code','schema_key','route','source','qualified','duration_ms') then
      raise exception 'analytics_properties_forbidden' using errcode = '22023';
    end if;
    if k in ('qualified') and jsonb_typeof(v) <> 'boolean' then
      raise exception 'analytics_properties_invalid' using errcode = '22023';
    elsif k = 'duration_ms' and (jsonb_typeof(v) <> 'number' or (v::text)::numeric < 0 or (v::text)::numeric > 86400000) then
      raise exception 'analytics_properties_invalid' using errcode = '22023';
    elsif k not in ('qualified','duration_ms') then
      if jsonb_typeof(v) <> 'string' then
        raise exception 'analytics_properties_invalid' using errcode = '22023';
      end if;
      text_value := trim(both '"' from v::text);
      if char_length(text_value) > 80
        or text_value ~* '(^|[^a-z0-9._%+-])[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}([^a-z0-9]|$)'
        or text_value ~ '[0-9][0-9 ()+.-]{7,}[0-9]'
        or text_value ~* '(bearer|password|secret|api[_-]?key|token)'
      then
        raise exception 'analytics_properties_pii_forbidden' using errcode = '22023';
      end if;
    end if;
  end loop;
end;
$$;

create function public.record_analytics_event(
  p_id uuid,
  p_organization_id uuid,
  p_site_id uuid,
  p_event_type text,
  p_session_id uuid,
  p_lead_id uuid,
  p_surface text,
  p_campaign text,
  p_field_key text,
  p_properties jsonb,
  p_occurred_at timestamptz
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  canonical_hash text;
  existing_hash text;
begin
  if p_event_type not in ('view','open','message','field','form','result','lead','route','booking','handoff')
    or p_surface not in ('chat','inline','modal','standalone','page')
    or p_occurred_at < now() - interval '31 days'
    or p_occurred_at > now() + interval '5 minutes'
    or not exists (select 1 from public.sites s where s.id=p_site_id and s.organization_id=p_organization_id)
  then raise exception 'analytics_event_invalid' using errcode = '22023'; end if;
  perform private.assert_analytics_properties(coalesce(p_properties, '{}'::jsonb));
  canonical_hash := encode(extensions.digest(convert_to(jsonb_build_object(
    'organizationId',p_organization_id,'siteId',p_site_id,'type',p_event_type,
    'sessionId',p_session_id,'leadId',p_lead_id,'surface',p_surface,
    'campaign',p_campaign,'fieldKey',p_field_key,'properties',coalesce(p_properties,'{}'::jsonb),
    'occurredAt',p_occurred_at
  )::text,'utf8'),'sha256'),'hex');
  insert into public.analytics_events(id,organization_id,site_id,event_type,session_id,lead_id,
    surface,campaign,field_key,properties,payload_hash,occurred_at)
  values(p_id,p_organization_id,p_site_id,p_event_type,p_session_id,p_lead_id,p_surface,p_campaign,
    p_field_key,coalesce(p_properties,'{}'::jsonb),canonical_hash,p_occurred_at)
  on conflict(id) do nothing;
  if found then return true; end if;
  select payload_hash into existing_hash from public.analytics_events where id=p_id;
  if existing_hash <> canonical_hash then
    raise exception 'analytics_event_idempotency_conflict' using errcode = '40001';
  end if;
  return false;
end;
$$;

revoke all on function public.record_analytics_event(uuid,uuid,uuid,text,uuid,uuid,text,text,text,jsonb,timestamptz)
  from public, anon, authenticated;
grant execute on function public.record_analytics_event(uuid,uuid,uuid,text,uuid,uuid,text,text,text,jsonb,timestamptz)
  to service_role;

