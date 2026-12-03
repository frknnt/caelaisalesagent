alter table public.connector_configs
  drop constraint connector_configs_endpoint_url_check;
alter table public.connector_configs
  add constraint connector_configs_endpoint_url_check check (
    char_length(endpoint_url) between 12 and 2048
    and (
      endpoint_url ~ '^https://'
      or endpoint_url ~ '^http://(127[.]0[.]0[.]1|localhost)(:[0-9]+)?(/|$)'
    )
  );

create or replace function public.configure_connector(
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
    or not (
      endpoint_url ~ '^https://'
      or endpoint_url ~ '^http://(127[.]0[.]0[.]1|localhost)(:[0-9]+)?(/|$)'
    )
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

revoke all on function public.configure_connector(uuid, text, text, text, jsonb, text, timestamptz, boolean, uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.configure_connector(uuid, text, text, text, jsonb, text, timestamptz, boolean, uuid, uuid)
  to authenticated;
