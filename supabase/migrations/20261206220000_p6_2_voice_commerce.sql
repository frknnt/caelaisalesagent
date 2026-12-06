-- P6.2 voice/phone sessions and e-commerce actions.
-- Voice: AI disclosure before the session exists, recording consent before any
-- transcript row, human transfer silences the agent. Commerce: the server
-- quotes price and stock, the visitor confirms the exact quote, payment happens
-- only at the provider (redirect) and only a signed provider event marks a
-- checkout paid. Order status needs a verified identity bound to the same
-- widget session. Every write goes through service-role RPCs; members read.

-- Voice ---------------------------------------------------------------------------

create table public.voice_sessions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  site_id uuid not null,
  provider text not null check (provider ~ '^[a-z][a-z0-9_]{1,31}$'),
  call_ref_hash text not null check (call_ref_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'active' check (status in ('active', 'transferred', 'ended')),
  ai_disclosure_version text not null check (ai_disclosure_version ~ '^[a-z0-9][a-z0-9_.-]{0,39}$'),
  recording_consent text not null default 'pending'
    check (recording_consent in ('pending', 'granted', 'declined')),
  consent_purpose text check (consent_purpose is null or consent_purpose = 'call_transcript'),
  consent_text_version text check (consent_text_version is null or consent_text_version ~ '^[a-z0-9][a-z0-9_.-]{0,39}$'),
  consent_source text check (consent_source is null or consent_source = 'voice_prompt'),
  consent_recorded_at timestamptz,
  transfer_reason text check (transfer_reason is null or transfer_reason in ('caller_request', 'agent_handoff', 'risk')),
  transferred_at timestamptz,
  ended_at timestamptz,
  turn_count integer not null default 0 check (turn_count >= 0),
  interruption_count integer not null default 0 check (interruption_count >= 0),
  max_first_audio_ms integer check (max_first_audio_ms is null or max_first_audio_ms between 0 and 600000),
  created_at timestamptz not null default now(),
  foreign key (organization_id, site_id) references public.sites (organization_id, id) on delete cascade,
  unique (organization_id, id),
  unique (organization_id, provider, call_ref_hash),
  check ((recording_consent = 'pending') = (consent_recorded_at is null)),
  check ((recording_consent = 'pending') = (consent_text_version is null)),
  check ((recording_consent = 'pending') = (consent_purpose is null)),
  check ((recording_consent = 'pending') = (consent_source is null)),
  check ((transferred_at is null) = (transfer_reason is null))
);

create index voice_sessions_site_idx on public.voice_sessions (organization_id, site_id, created_at desc);
create index voice_sessions_site_fk_idx on public.voice_sessions (site_id);

create table public.voice_transcript_segments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  session_id uuid not null,
  seq integer not null check (seq between 1 and 10000),
  speaker text not null check (speaker in ('caller', 'agent', 'human')),
  body text not null check (char_length(body) between 1 and 2000),
  interrupted boolean not null default false,
  first_audio_ms integer check (first_audio_ms is null or first_audio_ms between 0 and 600000),
  created_at timestamptz not null default now(),
  foreign key (organization_id, session_id)
    references public.voice_sessions (organization_id, id) on delete cascade,
  unique (session_id, seq),
  check (speaker = 'agent' or (not interrupted and first_audio_ms is null))
);

create index voice_transcript_segments_org_session_idx
  on public.voice_transcript_segments (organization_id, session_id, seq);

-- Commerce ------------------------------------------------------------------------

create table public.commerce_checkouts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  site_id uuid not null,
  widget_session_id uuid references public.widget_sessions (id) on delete set null,
  provider text not null check (provider ~ '^[a-z][a-z0-9_]{1,31}$'),
  idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9:_-]{8,128}$'),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  lines jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 20),
  total_minor bigint not null check (total_minor between 1 and 100000000000),
  quote_hash text not null check (quote_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'awaiting_confirmation'
    check (status in ('awaiting_confirmation', 'redirected', 'paid', 'failed', 'review')),
  provider_checkout_ref text check (provider_checkout_ref is null or provider_checkout_ref ~ '^[A-Za-z0-9_-]{3,128}$'),
  redirect_url text check (redirect_url is null or (redirect_url ~ '^https://[^\s]+$' and char_length(redirect_url) <= 2000)),
  expires_at timestamptz not null,
  confirmed_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (organization_id, site_id) references public.sites (organization_id, id) on delete cascade,
  unique (organization_id, id),
  unique (organization_id, idempotency_key),
  unique (provider, provider_checkout_ref),
  check ((status = 'awaiting_confirmation') = (confirmed_at is null)),
  check ((confirmed_at is null) = (provider_checkout_ref is null)),
  check ((confirmed_at is null) = (redirect_url is null)),
  check ((status = 'paid') = (paid_at is not null))
);

create index commerce_checkouts_site_idx on public.commerce_checkouts (organization_id, site_id, created_at desc);
create index commerce_checkouts_site_fk_idx on public.commerce_checkouts (site_id);
create index commerce_checkouts_widget_session_idx on public.commerce_checkouts (widget_session_id);

create table public.commerce_payment_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  checkout_id uuid not null,
  provider text not null check (provider ~ '^[a-z][a-z0-9_]{1,31}$'),
  event_id text not null check (event_id ~ '^[A-Za-z0-9_-]{3,128}$'),
  outcome text not null check (outcome in ('succeeded', 'failed')),
  amount_minor bigint not null check (amount_minor >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  applied text not null check (applied in ('paid', 'failed', 'amount_mismatch', 'ignored')),
  received_at timestamptz not null default now(),
  foreign key (organization_id, checkout_id)
    references public.commerce_checkouts (organization_id, id) on delete cascade,
  unique (provider, event_id)
);

create index commerce_payment_events_checkout_idx
  on public.commerce_payment_events (organization_id, checkout_id, received_at);

create table public.commerce_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  site_id uuid not null,
  checkout_id uuid,
  provider text not null check (provider ~ '^[a-z][a-z0-9_]{1,31}$'),
  order_ref text not null check (order_ref ~ '^[A-Za-z0-9_-]{3,64}$'),
  customer_contact_hash text not null check (customer_contact_hash ~ '^[0-9a-f]{64}$'),
  status text not null
    check (status in ('paid', 'fulfilling', 'shipped', 'delivered', 'cancelled', 'refunded')),
  total_minor bigint not null check (total_minor >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, site_id) references public.sites (organization_id, id) on delete cascade,
  foreign key (organization_id, checkout_id)
    references public.commerce_checkouts (organization_id, id) on delete set null (checkout_id),
  unique (organization_id, provider, order_ref)
);

create index commerce_orders_site_fk_idx on public.commerce_orders (organization_id, site_id);
create index commerce_orders_checkout_idx on public.commerce_orders (organization_id, checkout_id);

create table public.commerce_identity_challenges (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  site_id uuid not null,
  widget_session_id uuid not null references public.widget_sessions (id) on delete cascade,
  contact_hash text not null check (contact_hash ~ '^[0-9a-f]{64}$'),
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  attempts integer not null default 0 check (attempts between 0 and 5),
  expires_at timestamptz not null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (organization_id, site_id) references public.sites (organization_id, id) on delete cascade
);

create index commerce_identity_challenges_session_idx
  on public.commerce_identity_challenges (widget_session_id, created_at desc);
create index commerce_identity_challenges_site_idx
  on public.commerce_identity_challenges (organization_id, site_id);

insert into private.personal_data_inventory (table_name, category, erasure, note) values
  ('commerce_checkouts', 'channel', 'anonymize', 'Cart quote; widget session link is cut, provider refs stay as payment evidence'),
  ('commerce_identity_challenges', 'identity', 'delete', 'Hashed contact and one-time code for order lookup');

-- RLS and grants ------------------------------------------------------------------

alter table public.voice_sessions enable row level security;
alter table public.voice_transcript_segments enable row level security;
alter table public.commerce_checkouts enable row level security;
alter table public.commerce_payment_events enable row level security;
alter table public.commerce_orders enable row level security;
alter table public.commerce_identity_challenges enable row level security;

revoke all on table public.voice_sessions, public.voice_transcript_segments,
  public.commerce_checkouts, public.commerce_payment_events, public.commerce_orders,
  public.commerce_identity_challenges
  from public, anon, authenticated, service_role;
grant select on table public.voice_sessions, public.voice_transcript_segments,
  public.commerce_checkouts, public.commerce_payment_events, public.commerce_orders
  to authenticated, service_role;
-- Identity challenges hold hashes only and are never listed, not even to members.

create policy voice_sessions_select_member on public.voice_sessions
  for select to authenticated using ((select private.is_organization_member(organization_id)));
create policy voice_transcript_segments_select_member on public.voice_transcript_segments
  for select to authenticated using ((select private.is_organization_member(organization_id)));
create policy commerce_checkouts_select_member on public.commerce_checkouts
  for select to authenticated using ((select private.is_organization_member(organization_id)));
create policy commerce_payment_events_select_member on public.commerce_payment_events
  for select to authenticated using ((select private.is_organization_member(organization_id)));
create policy commerce_orders_select_member on public.commerce_orders
  for select to authenticated using ((select private.is_organization_member(organization_id)));

-- Voice RPCs ----------------------------------------------------------------------

create function private.require_site_of_organization(p_organization_id uuid, p_site_id uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.sites s where s.id = p_site_id and s.organization_id = p_organization_id
  ) then
    raise exception 'p62_tenant_denied' using errcode = '42501';
  end if;
end;
$$;

create function private.lock_voice_session(p_organization_id uuid, p_session_id uuid)
returns public.voice_sessions
language plpgsql
set search_path = ''
as $$
declare
  v_session public.voice_sessions;
begin
  select * into v_session from public.voice_sessions
  where id = p_session_id and organization_id = p_organization_id
  for update;
  if not found then
    raise exception 'voice_session_not_found' using errcode = 'P0002';
  end if;
  return v_session;
end;
$$;

-- The adapter calls this only after the AI disclosure was played to the caller.
create function public.voice_start_session(
  p_organization_id uuid,
  p_site_id uuid,
  p_provider text,
  p_call_ref_hash text,
  p_disclosure_version text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform private.require_site_of_organization(p_organization_id, p_site_id);
  if p_disclosure_version is null or p_disclosure_version !~ '^[a-z0-9][a-z0-9_.-]{0,39}$' then
    raise exception 'voice_ai_disclosure_required' using errcode = '22023';
  end if;
  insert into public.voice_sessions (organization_id, site_id, provider, call_ref_hash, ai_disclosure_version)
  values (p_organization_id, p_site_id, p_provider, p_call_ref_hash, p_disclosure_version)
  on conflict (organization_id, provider, call_ref_hash) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.voice_sessions
    where organization_id = p_organization_id and provider = p_provider and call_ref_hash = p_call_ref_hash;
  end if;
  return v_id;
end;
$$;

create function public.voice_record_consent(
  p_organization_id uuid,
  p_session_id uuid,
  p_granted boolean,
  p_text_version text
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.voice_sessions;
begin
  v_session := private.lock_voice_session(p_organization_id, p_session_id);
  if v_session.recording_consent <> 'pending' then
    return v_session.recording_consent;
  end if;
  if p_granted is null or p_text_version is null then
    raise exception 'voice_consent_invalid' using errcode = '22023';
  end if;
  update public.voice_sessions
  set recording_consent = case when p_granted then 'granted' else 'declined' end,
      consent_purpose = 'call_transcript',
      consent_text_version = p_text_version,
      consent_source = 'voice_prompt',
      consent_recorded_at = now()
  where id = v_session.id;
  return case when p_granted then 'granted' else 'declined' end;
end;
$$;

create function public.voice_append_segment(
  p_organization_id uuid,
  p_session_id uuid,
  p_speaker text,
  p_body text,
  p_interrupted boolean default false,
  p_first_audio_ms integer default null
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.voice_sessions;
  v_seq integer;
begin
  v_session := private.lock_voice_session(p_organization_id, p_session_id);
  if v_session.recording_consent <> 'granted' then
    raise exception 'voice_transcript_consent_required' using errcode = '42501';
  end if;
  if v_session.status = 'ended' then
    raise exception 'voice_session_ended' using errcode = '55000';
  end if;
  if v_session.status = 'transferred' and p_speaker = 'agent' then
    raise exception 'voice_agent_silenced' using errcode = '55000';
  end if;
  select coalesce(max(seq), 0) + 1 into v_seq
  from public.voice_transcript_segments where session_id = v_session.id;
  insert into public.voice_transcript_segments (
    organization_id, session_id, seq, speaker, body, interrupted, first_audio_ms
  ) values (
    p_organization_id, v_session.id, v_seq, p_speaker, p_body,
    coalesce(p_interrupted, false), p_first_audio_ms
  );
  update public.voice_sessions
  set turn_count = turn_count + case when p_speaker = 'caller' then 1 else 0 end,
      interruption_count = interruption_count + case when coalesce(p_interrupted, false) then 1 else 0 end,
      max_first_audio_ms = greatest(coalesce(max_first_audio_ms, 0), coalesce(p_first_audio_ms, 0))
  where id = v_session.id;
  return v_seq;
end;
$$;

create function public.voice_transfer_session(
  p_organization_id uuid,
  p_session_id uuid,
  p_reason text
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.voice_sessions;
begin
  v_session := private.lock_voice_session(p_organization_id, p_session_id);
  if v_session.status = 'ended' then
    raise exception 'voice_session_ended' using errcode = '55000';
  end if;
  if v_session.status = 'active' then
    update public.voice_sessions
    set status = 'transferred', transfer_reason = p_reason, transferred_at = now()
    where id = v_session.id;
  end if;
  return 'transferred';
end;
$$;

create function public.voice_end_session(p_organization_id uuid, p_session_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.voice_sessions;
begin
  v_session := private.lock_voice_session(p_organization_id, p_session_id);
  if v_session.status <> 'ended' then
    update public.voice_sessions set status = 'ended', ended_at = now() where id = v_session.id;
  end if;
  return 'ended';
end;
$$;

-- Commerce RPCs -------------------------------------------------------------------

create function private.commerce_lines_total(p_lines jsonb)
returns bigint
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_line jsonb;
  v_total bigint := 0;
begin
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 20 then
    raise exception 'commerce_cart_invalid' using errcode = '22023';
  end if;
  for v_line in select value from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(v_line) <> 'object'
      or (select count(*) from jsonb_object_keys(v_line)) <> 4
      or jsonb_typeof(v_line -> 'sku') <> 'string'
      or (v_line ->> 'sku') !~ '^[A-Za-z0-9_-]{1,64}$'
      or jsonb_typeof(v_line -> 'name') <> 'string'
      or char_length(v_line ->> 'name') not between 1 and 200
      or jsonb_typeof(v_line -> 'quantity') <> 'number'
      or (v_line ->> 'quantity') !~ '^[0-9]{1,2}$'
      or (v_line ->> 'quantity')::integer not between 1 and 20
      or jsonb_typeof(v_line -> 'unitPriceMinor') <> 'number'
      or (v_line ->> 'unitPriceMinor') !~ '^[0-9]{1,10}$'
      or (v_line ->> 'unitPriceMinor')::bigint < 1 then
      raise exception 'commerce_cart_invalid' using errcode = '22023';
    end if;
    v_total := v_total + (v_line ->> 'quantity')::bigint * (v_line ->> 'unitPriceMinor')::bigint;
  end loop;
  return v_total;
end;
$$;

create function private.require_widget_session(
  p_organization_id uuid,
  p_site_id uuid,
  p_widget_session_id uuid
) returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.widget_sessions w
    where w.id = p_widget_session_id and w.organization_id = p_organization_id and w.site_id = p_site_id
  ) then
    raise exception 'p62_tenant_denied' using errcode = '42501';
  end if;
end;
$$;

-- Stores a server quote (prices and stock came from the provider, never the model).
create function public.commerce_create_checkout(
  p_organization_id uuid,
  p_site_id uuid,
  p_widget_session_id uuid,
  p_provider text,
  p_idempotency_key text,
  p_currency text,
  p_lines jsonb,
  p_quote_hash text,
  p_ttl_seconds integer default 900
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.commerce_checkouts;
  v_id uuid;
begin
  perform private.require_widget_session(p_organization_id, p_site_id, p_widget_session_id);
  if p_ttl_seconds is null or p_ttl_seconds not between 60 and 3600 then
    raise exception 'commerce_cart_invalid' using errcode = '22023';
  end if;
  select * into v_existing from public.commerce_checkouts
  where organization_id = p_organization_id and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.quote_hash <> p_quote_hash or v_existing.widget_session_id is distinct from p_widget_session_id then
      raise exception 'commerce_idempotency_conflict' using errcode = '23505';
    end if;
    return v_existing.id;
  end if;
  insert into public.commerce_checkouts (
    organization_id, site_id, widget_session_id, provider, idempotency_key, currency,
    lines, total_minor, quote_hash, expires_at
  ) values (
    p_organization_id, p_site_id, p_widget_session_id, p_provider, p_idempotency_key, p_currency,
    p_lines, private.commerce_lines_total(p_lines), p_quote_hash,
    now() + make_interval(secs => p_ttl_seconds)
  ) returning id into v_id;
  return v_id;
end;
$$;

-- Runs only after the visitor confirmed the exact quote in the widget UI and
-- the server re-quoted the cart. The redirect URL points at the provider.
create function public.commerce_confirm_checkout(
  p_organization_id uuid,
  p_checkout_id uuid,
  p_widget_session_id uuid,
  p_quote_hash text,
  p_provider_ref text,
  p_redirect_url text
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_checkout public.commerce_checkouts;
begin
  select * into v_checkout from public.commerce_checkouts
  where id = p_checkout_id and organization_id = p_organization_id
  for update;
  if not found or v_checkout.widget_session_id is distinct from p_widget_session_id then
    raise exception 'commerce_checkout_not_found' using errcode = 'P0002';
  end if;
  if v_checkout.status = 'redirected' and v_checkout.provider_checkout_ref = p_provider_ref then
    return v_checkout.redirect_url;
  end if;
  if v_checkout.status <> 'awaiting_confirmation' then
    raise exception 'commerce_checkout_not_confirmable' using errcode = '55000';
  end if;
  if v_checkout.expires_at <= now() then
    raise exception 'commerce_checkout_expired' using errcode = '55000';
  end if;
  if v_checkout.quote_hash <> p_quote_hash then
    raise exception 'commerce_quote_changed' using errcode = '55000';
  end if;
  if p_redirect_url is null or p_redirect_url !~ '^https://[^\s]+$' then
    raise exception 'commerce_redirect_invalid' using errcode = '22023';
  end if;
  update public.commerce_checkouts
  set status = 'redirected', confirmed_at = now(),
      provider_checkout_ref = p_provider_ref, redirect_url = p_redirect_url
  where id = v_checkout.id;
  return p_redirect_url;
end;
$$;

-- The only path to 'paid': a verified provider event whose amount and
-- currency equal the confirmed quote. A replayed event changes nothing.
create function public.commerce_apply_payment_event(
  p_provider text,
  p_event_id text,
  p_provider_ref text,
  p_outcome text,
  p_amount_minor bigint,
  p_currency text,
  p_order_ref text,
  p_customer_contact_hash text
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_checkout public.commerce_checkouts;
  v_applied text;
begin
  select applied into v_applied from public.commerce_payment_events
  where provider = p_provider and event_id = p_event_id;
  if found then
    return v_applied;
  end if;
  select * into v_checkout from public.commerce_checkouts
  where provider = p_provider and provider_checkout_ref = p_provider_ref
  for update;
  if not found then
    raise exception 'commerce_checkout_unknown' using errcode = 'P0002';
  end if;
  if v_checkout.status <> 'redirected' then
    v_applied := 'ignored';
  elsif p_outcome = 'failed' then
    v_applied := 'failed';
    update public.commerce_checkouts set status = 'failed' where id = v_checkout.id;
  elsif p_outcome = 'succeeded' and p_amount_minor = v_checkout.total_minor and p_currency = v_checkout.currency then
    v_applied := 'paid';
    update public.commerce_checkouts set status = 'paid', paid_at = now() where id = v_checkout.id;
    insert into public.commerce_orders (
      organization_id, site_id, checkout_id, provider, order_ref, customer_contact_hash,
      status, total_minor, currency
    ) values (
      v_checkout.organization_id, v_checkout.site_id, v_checkout.id, p_provider, p_order_ref,
      p_customer_contact_hash, 'paid', v_checkout.total_minor, v_checkout.currency
    );
  else
    v_applied := 'amount_mismatch';
    update public.commerce_checkouts set status = 'review' where id = v_checkout.id;
  end if;
  insert into public.commerce_payment_events (
    organization_id, checkout_id, provider, event_id, outcome, amount_minor, currency, applied
  ) values (
    v_checkout.organization_id, v_checkout.id, p_provider, p_event_id, p_outcome,
    p_amount_minor, p_currency, v_applied
  );
  return v_applied;
end;
$$;

create function public.commerce_update_order_status(
  p_organization_id uuid,
  p_provider text,
  p_order_ref text,
  p_status text
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if p_status not in ('fulfilling', 'shipped', 'delivered', 'cancelled', 'refunded') then
    raise exception 'commerce_order_status_invalid' using errcode = '22023';
  end if;
  update public.commerce_orders
  set status = p_status, updated_at = now()
  where organization_id = p_organization_id and provider = p_provider and order_ref = p_order_ref
  returning status into v_status;
  if v_status is null then
    raise exception 'commerce_order_not_found' using errcode = 'P0002';
  end if;
  return v_status;
end;
$$;

create function public.commerce_start_identity_challenge(
  p_organization_id uuid,
  p_site_id uuid,
  p_widget_session_id uuid,
  p_contact_hash text,
  p_code_hash text,
  p_ttl_seconds integer default 600
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform private.require_widget_session(p_organization_id, p_site_id, p_widget_session_id);
  if p_ttl_seconds is null or p_ttl_seconds not between 60 and 1800 then
    raise exception 'commerce_identity_invalid' using errcode = '22023';
  end if;
  if (select count(*) from public.commerce_identity_challenges
      where widget_session_id = p_widget_session_id and created_at > now() - interval '15 minutes') >= 3 then
    raise exception 'commerce_identity_rate_limited' using errcode = '54000';
  end if;
  insert into public.commerce_identity_challenges (
    organization_id, site_id, widget_session_id, contact_hash, code_hash, expires_at
  ) values (
    p_organization_id, p_site_id, p_widget_session_id, p_contact_hash, p_code_hash,
    now() + make_interval(secs => p_ttl_seconds)
  ) returning id into v_id;
  return v_id;
end;
$$;

create function public.commerce_verify_identity_challenge(
  p_organization_id uuid,
  p_challenge_id uuid,
  p_widget_session_id uuid,
  p_code_hash text
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_challenge public.commerce_identity_challenges;
begin
  select * into v_challenge from public.commerce_identity_challenges
  where id = p_challenge_id and organization_id = p_organization_id
    and widget_session_id = p_widget_session_id
  for update;
  if not found or v_challenge.expires_at <= now() or v_challenge.attempts >= 5 then
    return false;
  end if;
  if v_challenge.verified_at is not null then
    return true;
  end if;
  if v_challenge.code_hash = p_code_hash then
    update public.commerce_identity_challenges
    set verified_at = now(), attempts = attempts + 1 where id = v_challenge.id;
    return true;
  end if;
  update public.commerce_identity_challenges set attempts = attempts + 1 where id = v_challenge.id;
  return false;
end;
$$;

-- Same empty answer for "no such order" and "not yours": no existence leak.
create function public.commerce_verified_order_status(
  p_organization_id uuid,
  p_widget_session_id uuid,
  p_challenge_id uuid,
  p_order_ref text
) returns table (order_ref text, status text, total_minor bigint, currency text, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select o.order_ref, o.status, o.total_minor, o.currency, o.updated_at
  from public.commerce_identity_challenges c
  join public.commerce_orders o
    on o.organization_id = c.organization_id
   and o.site_id = c.site_id
   and o.customer_contact_hash = c.contact_hash
  where c.id = p_challenge_id
    and c.organization_id = p_organization_id
    and c.widget_session_id = p_widget_session_id
    and c.verified_at is not null
    and c.verified_at > now() - interval '30 minutes'
    and o.order_ref = p_order_ref;
$$;

-- Function grants -----------------------------------------------------------------

revoke all on function private.require_site_of_organization(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function private.lock_voice_session(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function private.commerce_lines_total(jsonb) from public, anon, authenticated, service_role;
revoke all on function private.require_widget_session(uuid, uuid, uuid) from public, anon, authenticated, service_role;

revoke all on function public.voice_start_session(uuid, uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.voice_record_consent(uuid, uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.voice_append_segment(uuid, uuid, text, text, boolean, integer) from public, anon, authenticated;
revoke all on function public.voice_transfer_session(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.voice_end_session(uuid, uuid) from public, anon, authenticated;
revoke all on function public.commerce_create_checkout(uuid, uuid, uuid, text, text, text, jsonb, text, integer) from public, anon, authenticated;
revoke all on function public.commerce_confirm_checkout(uuid, uuid, uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.commerce_apply_payment_event(text, text, text, text, bigint, text, text, text) from public, anon, authenticated;
revoke all on function public.commerce_update_order_status(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.commerce_start_identity_challenge(uuid, uuid, uuid, text, text, integer) from public, anon, authenticated;
revoke all on function public.commerce_verify_identity_challenge(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.commerce_verified_order_status(uuid, uuid, uuid, text) from public, anon, authenticated;

grant execute on function public.voice_start_session(uuid, uuid, text, text, text) to service_role;
grant execute on function public.voice_record_consent(uuid, uuid, boolean, text) to service_role;
grant execute on function public.voice_append_segment(uuid, uuid, text, text, boolean, integer) to service_role;
grant execute on function public.voice_transfer_session(uuid, uuid, text) to service_role;
grant execute on function public.voice_end_session(uuid, uuid) to service_role;
grant execute on function public.commerce_create_checkout(uuid, uuid, uuid, text, text, text, jsonb, text, integer) to service_role;
grant execute on function public.commerce_confirm_checkout(uuid, uuid, uuid, text, text, text) to service_role;
grant execute on function public.commerce_apply_payment_event(text, text, text, text, bigint, text, text, text) to service_role;
grant execute on function public.commerce_update_order_status(uuid, text, text, text) to service_role;
grant execute on function public.commerce_start_identity_challenge(uuid, uuid, uuid, text, text, integer) to service_role;
grant execute on function public.commerce_verify_identity_challenge(uuid, uuid, uuid, text) to service_role;
grant execute on function public.commerce_verified_order_status(uuid, uuid, uuid, text) to service_role;
