-- Paket bayrakları: canlı sohbet, hafıza (özetler ve ziyaretçi hafızası) ve
-- içgörü (analiz) planla açılıp kapanır. Bayrak plan satırındadır; limitli
-- metrikler plan_entitlements'ta kalır. Mevcut planların hepsi açık başlar,
-- böylece bugünkü müşteriler aynı davranışı görür. Kapalı bayrak:
--   * sitede ilgili ayar açılamaz (trigger reddeder),
--   * plan_features() kapalı döner; sunucu sayfayı kilitler, API reddeder,
--     widget çalışma anında özelliği kapalı sayar.
-- İnsana devretme yolu (handoff URL, kredi bitince devir, gelen kutusu)
-- canlı sohbet bayrağından bağımsızdır.

alter table public.billing_plans
  add column feature_live_chat boolean,
  add column feature_memory boolean,
  add column feature_insights boolean;
alter table public.billing_plans
  alter column feature_live_chat set default true,
  alter column feature_memory set default true,
  alter column feature_insights set default true;
update public.billing_plans
set feature_live_chat = coalesce(feature_live_chat, true),
    feature_memory = coalesce(feature_memory, true),
    feature_insights = coalesce(feature_insights, true)
where feature_live_chat is null or feature_memory is null or feature_insights is null;
alter table public.billing_plans add constraint billing_plans_feature_flags_present
  check (feature_live_chat is not null and feature_memory is not null and feature_insights is not null) not valid;
alter table public.billing_plans validate constraint billing_plans_feature_flags_present;
alter table public.billing_plans
  alter column feature_live_chat set not null,
  alter column feature_memory set not null,
  alter column feature_insights set not null;
alter table public.billing_plans drop constraint billing_plans_feature_flags_present;

-- The tenant's current plan flags. No subscription means every flag is off.
create function private.plan_features(p_organization_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((
    select jsonb_build_object(
      'live_chat', p.feature_live_chat,
      'memory', p.feature_memory,
      'insights', p.feature_insights)
    from public.billing_subscriptions s
    join public.billing_plans p on p.id = s.plan_id
    where s.organization_id = p_organization_id
  ), '{"live_chat": false, "memory": false, "insights": false}'::jsonb);
$$;

create function private.plan_feature_enabled(p_organization_id uuid, p_feature text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if p_feature is null or p_feature not in ('live_chat', 'memory', 'insights') then
    raise exception 'plan_feature_invalid' using errcode = '22023';
  end if;
  return coalesce((private.plan_features(p_organization_id) ->> p_feature)::boolean, false);
end;
$$;

-- Members read their own plan's flags; the server role reads any tenant's.
create function public.plan_features(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if current_user <> 'service_role' and not private.is_organization_member(p_organization_id) then
    raise exception 'plan_features_access_denied' using errcode = '42501';
  end if;
  return private.plan_features(p_organization_id);
end;
$$;

-- A locked feature cannot be switched on for a site. A new site on such a
-- plan starts with it off; settings that were on before the plan changed stay
-- stored (the runtime ignores them) so an upgrade restores them.
create function private.enforce_site_plan_features()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  features jsonb := private.plan_features(new.organization_id);
  live_chat boolean := (features ->> 'live_chat')::boolean;
  memory boolean := (features ->> 'memory')::boolean;
begin
  if tg_op = 'INSERT' then
    if not live_chat then new.live_chat_enabled := false; end if;
    if not memory then
      new.conversation_summaries_enabled := false;
      new.customer_profile_memory_enabled := false;
      new.cross_conversation_personalization_enabled := false;
    end if;
    return new;
  end if;
  if not live_chat and new.live_chat_enabled and not old.live_chat_enabled then
    raise exception 'plan_feature_locked:live_chat' using errcode = '42501';
  end if;
  if not memory and (
    (new.conversation_summaries_enabled and not old.conversation_summaries_enabled)
    or (new.customer_profile_memory_enabled and not old.customer_profile_memory_enabled)
    or (new.cross_conversation_personalization_enabled and not old.cross_conversation_personalization_enabled)
  ) then
    raise exception 'plan_feature_locked:memory' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger sites_plan_features_before_write
before insert or update of live_chat_enabled, conversation_summaries_enabled,
  customer_profile_memory_enabled, cross_conversation_personalization_enabled
on public.sites for each row execute function private.enforce_site_plan_features();

-- Cael staff turn plan flags on or off, with an audit record.
create function public.platform_set_plan_features(
  p_plan_id text, p_features jsonb, p_reason_code text, p_justification text
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
  plan public.billing_plans;
  before_value jsonb;
  after_value jsonb;
  affected integer;
begin
  select * into plan from public.billing_plans where id = p_plan_id for update;
  if not found then
    raise exception 'platform_plan_not_found' using errcode = '22023';
  end if;
  if p_features is null or jsonb_typeof(p_features) <> 'object' or p_features = '{}'::jsonb
    or exists (
      select 1 from jsonb_each(p_features) f
      where f.key not in ('live_chat', 'memory', 'insights') or jsonb_typeof(f.value) <> 'boolean'
    ) then
    raise exception 'platform_plan_features_invalid' using errcode = '22023';
  end if;
  before_value := jsonb_build_object('live_chat', plan.feature_live_chat,
    'memory', plan.feature_memory, 'insights', plan.feature_insights);
  after_value := before_value || p_features;
  update public.billing_plans
  set feature_live_chat = (after_value ->> 'live_chat')::boolean,
      feature_memory = (after_value ->> 'memory')::boolean,
      feature_insights = (after_value ->> 'insights')::boolean
  where id = p_plan_id;
  select count(*) into affected from public.billing_subscriptions where plan_id = p_plan_id;
  perform private.record_platform_action(staff_role, null, 'platform.plan_features_set',
    'billing_plan', null, p_reason_code, p_justification,
    jsonb_build_object('plan_id', p_plan_id, 'features', before_value),
    jsonb_build_object('plan_id', p_plan_id, 'features', after_value, 'subscribers', affected));
  return affected;
end;
$$;

revoke all on function private.plan_features(uuid) from public, anon, authenticated;
revoke all on function private.plan_feature_enabled(uuid, text) from public, anon, authenticated;
revoke all on function private.enforce_site_plan_features() from public, anon, authenticated;
revoke all on function public.plan_features(uuid) from public, anon;
revoke all on function public.platform_set_plan_features(text, jsonb, text, text) from public, anon, service_role;
grant execute on function public.plan_features(uuid) to authenticated, service_role;
grant execute on function public.platform_set_plan_features(text, jsonb, text, text) to authenticated;
