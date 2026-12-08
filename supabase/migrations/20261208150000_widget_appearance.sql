-- Widget appearance beyond color and corner: a subtitle under the title,
-- up to three conversation starters, an optional label on the launcher and
-- the launcher's distance from the corner. Auto open and a greeting bubble
-- are left out: the loader has no room for them in its 6 KiB gzip budget.
-- All of it is public by nature (shown to every visitor) and is read by the
-- widget server with the site id the key check already resolved.

-- Expand only: nullable columns without a default rewrite nothing. Existing
-- sites keep null, which the widget reads as "none" (no starters, no offset).
alter table public.sites
  add column widget_subtitle text
    check (widget_subtitle is null or char_length(widget_subtitle) between 1 and 80),
  add column widget_starters text[]
    check (cardinality(widget_starters) <= 3),
  add column widget_launcher_label text
    check (widget_launcher_label is null or char_length(widget_launcher_label) between 1 and 40),
  add column widget_offset_x smallint
    check (widget_offset_x between 0 and 240),
  add column widget_offset_y smallint
    check (widget_offset_y between 0 and 240);
-- New sites start from the same values. Metadata only, no table rewrite.
alter table public.sites alter column widget_starters set default '{}';
alter table public.sites alter column widget_offset_x set default 0;
alter table public.sites alter column widget_offset_y set default 0;

create function private.clean_widget_starters(p_starters text[])
returns text[] language plpgsql immutable set search_path = '' as $$
declare cleaned text[];
begin
  select coalesce(array_agg(btrim(item)), '{}') into cleaned
  from unnest(coalesce(p_starters, '{}')) as item where btrim(item) <> '';
  if cardinality(cleaned) > 3
    or exists (select 1 from unnest(cleaned) as item where char_length(item) > 80) then
    raise exception 'widget_appearance_invalid' using errcode = '22023';
  end if;
  return cleaned;
end;
$$;

-- Owner, admin or editor of the site's organization.
create function public.save_widget_appearance(
  p_site_id uuid,
  p_accent_color text,
  p_widget_position text,
  p_subtitle text,
  p_starters text[],
  p_launcher_label text,
  p_offset_x smallint,
  p_offset_y smallint
) returns void language plpgsql security definer set search_path = '' as $$
declare
  target public.sites;
  starters text[];
begin
  select * into target from public.sites where id = p_site_id for update;
  if target.id is null or not (select private.has_organization_role(
    target.organization_id, array['owner', 'admin', 'editor'])) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  if coalesce(p_accent_color, '') !~ '^#[0-9a-f]{6}$'
    or p_widget_position not in ('bottom-right', 'bottom-left') then
    raise exception 'widget_appearance_invalid' using errcode = '22023';
  end if;
  begin
    starters := private.clean_widget_starters(p_starters);
    update public.sites set
      widget_accent_color = p_accent_color,
      widget_position = p_widget_position,
      widget_subtitle = nullif(btrim(coalesce(p_subtitle, '')), ''),
      widget_starters = starters,
      widget_launcher_label = nullif(btrim(coalesce(p_launcher_label, '')), ''),
      widget_offset_x = p_offset_x,
      widget_offset_y = p_offset_y,
      updated_at = now()
    where id = p_site_id;
  exception when check_violation or not_null_violation then
    raise exception 'widget_appearance_invalid' using errcode = '22023';
  end;
  -- The wizard shows the same starters; keep its record in step.
  update public.assistant_setups
    set conversation_starters = starters, updated_at = now()
    where site_id = p_site_id;
end;
$$;

-- The wizard's starters now reach the live widget too.
create or replace function public.save_assistant_setup(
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
  if char_length(coalesce(p_role_description, '')) > 600
    or p_accent_color !~ '^#[0-9a-f]{6}$'
    or p_widget_position not in ('bottom-right', 'bottom-left') then
    raise exception 'assistant_setup_invalid' using errcode = '22023';
  end if;
  begin
    starters := private.clean_widget_starters(p_starters);
  exception when invalid_parameter_value then
    raise exception 'assistant_setup_invalid' using errcode = '22023';
  end;
  update public.assistant_setups
    set conversation_starters = starters,
        role_description = nullif(btrim(coalesce(p_role_description, '')), ''),
        updated_at = now()
    where site_id = p_site_id;
  update public.sites
    set widget_accent_color = p_accent_color, widget_position = p_widget_position,
        widget_starters = starters, updated_at = now()
    where id = p_site_id;
end;
$$;

revoke all on function private.clean_widget_starters(text[]) from public;
revoke all on function public.save_widget_appearance(uuid, text, text, text, text[], text, smallint, smallint) from public, anon, authenticated, service_role;
grant execute on function public.save_widget_appearance(uuid, text, text, text, text[], text, smallint, smallint) to authenticated;
