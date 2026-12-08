-- Quick setup wizard (Bilgi · Kişilik · Görünüm · Yayın). One setup row per
-- site records what the wizard asked: the assistant line, the store or
-- reservation platform (a direct connection is planned; recorded only), the
-- website to learn from once its domain is verified, conversation starters
-- and the role text. Writes go through the functions below only.

create table public.assistant_setups (
  site_id uuid primary key references public.sites(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  line text not null check (line in ('universal', 'ecommerce', 'hospitality')),
  platform text check (platform in (
    'shopify', 'woocommerce', 'ikas', 'ideasoft', 'tsoft', 'prestashop', 'xml_feed',
    'hotelrunner', 'elektraweb', 'mews', 'beds24', 'cloudbeds', 'none'
  )),
  website_url text check (
    website_url is null
    or (website_url ~ '^https://[^\s/@]+(/[^\s]*)?$' and char_length(website_url) <= 2048)
  ),
  conversation_starters text[] not null default '{}'
    check (cardinality(conversation_starters) <= 3),
  role_description text check (char_length(role_description) <= 600),
  status text not null default 'draft' check (status in ('draft', 'installed')),
  installed_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assistant_setups_installed_shape check ((status = 'installed') = (installed_at is not null))
);

create index assistant_setups_organization_idx on public.assistant_setups(organization_id, created_at desc);
create index assistant_setups_created_by_idx on public.assistant_setups(created_by);

alter table public.assistant_setups enable row level security;
create policy assistant_setups_member_read on public.assistant_setups
  for select to authenticated
  using ((select private.is_organization_member(organization_id)));

revoke all on public.assistant_setups from public, anon, authenticated, service_role;
grant select on public.assistant_setups to authenticated, service_role;

create function private.assistant_platform_fits(p_line text, p_platform text)
returns boolean language sql immutable set search_path = '' as $$
  select p_platform is null or p_platform = 'none'
    or (p_line = 'ecommerce' and p_platform in (
      'shopify', 'woocommerce', 'ikas', 'ideasoft', 'tsoft', 'prestashop', 'xml_feed'))
    or (p_line = 'hospitality' and p_platform in (
      'hotelrunner', 'elektraweb', 'mews', 'beds24', 'cloudbeds'));
$$;

-- Creates the site, its setup row and, with a website, a 30-day preview
-- domain and preview key in one transaction. Owner/admin only.
create function public.start_assistant_setup(
  p_organization_id uuid, p_site_name text, p_line text,
  p_platform text default null, p_website_url text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_site_id uuid;
  host text;
  expires timestamptz := now() + interval '30 days';
begin
  if not (select private.has_organization_role(p_organization_id, array['owner', 'admin'])) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_site_name, ''))) not between 2 and 120
    or p_line not in ('universal', 'ecommerce', 'hospitality')
    or not private.assistant_platform_fits(p_line, p_platform)
    or (p_website_url is not null and (
      p_website_url !~ '^https://[^\s/@]+(/[^\s]*)?$' or char_length(p_website_url) > 2048)) then
    raise exception 'assistant_setup_invalid' using errcode = '22023';
  end if;

  insert into public.sites(organization_id, name, public_name, widget_title)
  values (p_organization_id, btrim(p_site_name), btrim(p_site_name), btrim(p_site_name))
  returning id into new_site_id;
  insert into public.assistant_setups(
    site_id, organization_id, line, platform, website_url, created_by
  ) values (
    new_site_id, p_organization_id, p_line, p_platform, p_website_url, (select auth.uid())
  );

  if p_website_url is not null then
    host := lower(substring(p_website_url from '^https://([^/:?#]+)'));
    perform public.add_preview_domain(new_site_id, host, expires);
    perform public.create_site_key(new_site_id, 'preview', expires);
  end if;

  insert into public.audit_events (
    organization_id, actor_type, actor_user_id, action, entity_type, entity_id,
    outcome, metadata
  ) values (
    p_organization_id, 'user', (select auth.uid()), 'assistant_setup.started',
    'site', new_site_id, 'success',
    jsonb_build_object('line', p_line, 'platform', coalesce(p_platform, 'none'))
  );
  return new_site_id;
end;
$$;

-- Personality and look. Owner/admin/editor of the site's organization.
create function public.save_assistant_setup(
  p_site_id uuid, p_starters text[], p_role_description text,
  p_accent_color text, p_widget_position text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  target public.assistant_setups;
  starters text[];
begin
  select * into target from public.assistant_setups where site_id = p_site_id for update;
  if target.site_id is null or not (select private.has_organization_role(
    target.organization_id, array['owner', 'admin', 'editor'])) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  select coalesce(array_agg(btrim(item)), '{}') into starters
  from unnest(coalesce(p_starters, '{}')) as item where btrim(item) <> '';
  if cardinality(starters) > 3
    or exists (select 1 from unnest(starters) as item where char_length(item) > 80)
    or char_length(coalesce(p_role_description, '')) > 600
    or p_accent_color !~ '^#[0-9a-f]{6}$'
    or p_widget_position not in ('bottom-right', 'bottom-left') then
    raise exception 'assistant_setup_invalid' using errcode = '22023';
  end if;
  update public.assistant_setups
    set conversation_starters = starters,
        role_description = nullif(btrim(coalesce(p_role_description, '')), ''),
        updated_at = now()
    where site_id = p_site_id;
  update public.sites
    set widget_accent_color = p_accent_color, widget_position = p_widget_position,
        updated_at = now()
    where id = p_site_id;
end;
$$;

-- "Done, it's on my site": the owner says so; nothing here claims it checked.
create function public.mark_assistant_installed(p_site_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare target public.assistant_setups;
begin
  select * into target from public.assistant_setups where site_id = p_site_id for update;
  if target.site_id is null or not (select private.has_organization_role(
    target.organization_id, array['owner', 'admin'])) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  update public.assistant_setups
    set status = 'installed', installed_at = coalesce(installed_at, now()), updated_at = now()
    where site_id = p_site_id;
end;
$$;

revoke all on function private.assistant_platform_fits(text, text) from public;
revoke all on function public.start_assistant_setup(uuid, text, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.save_assistant_setup(uuid, text[], text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.mark_assistant_installed(uuid) from public, anon, authenticated, service_role;
grant execute on function public.start_assistant_setup(uuid, text, text, text, text) to authenticated;
grant execute on function public.save_assistant_setup(uuid, text[], text, text, text) to authenticated;
grant execute on function public.mark_assistant_installed(uuid) to authenticated;
