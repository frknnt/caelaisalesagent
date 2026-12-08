-- "Asistanınız ne için?": the business line an organization chose after sign
-- up. It shapes the customer panel (suggested steps, integration catalog,
-- template packs); it changes no plan, price, entitlement or data access.
-- null means not chosen yet, so the panel asks owners and admins once.
--
-- Only owners and admins choose it, through set_assistant_line, which audits
-- every change. organizations keeps its table-level update grant (P0.2), so a
-- trigger refuses a direct browser update of these columns.

alter table public.organizations
  add column assistant_line text
    check (assistant_line in ('universal', 'ecommerce', 'hospitality')),
  add column assistant_line_set_at timestamptz;

create function private.guard_assistant_line()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.assistant_line is distinct from old.assistant_line
      or new.assistant_line_set_at is distinct from old.assistant_line_set_at)
    and current_user in ('authenticated', 'anon') then
    raise exception 'assistant_line_rpc_only' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_assistant_line() from public, anon, authenticated;

create trigger organizations_guard_assistant_line
before update on public.organizations
for each row execute function private.guard_assistant_line();

create function public.set_assistant_line(
  p_organization_id uuid,
  p_line text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous text;
begin
  if not (select private.has_organization_role(p_organization_id, array['owner', 'admin'])) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  if p_line is null or p_line not in ('universal', 'ecommerce', 'hospitality') then
    raise exception 'assistant_line_invalid' using errcode = '22023';
  end if;

  select assistant_line into previous
  from public.organizations where id = p_organization_id for update;
  if previous is not distinct from p_line then return p_line; end if;

  update public.organizations
  set assistant_line = p_line, assistant_line_set_at = now(), updated_at = now()
  where id = p_organization_id;

  insert into public.audit_events (
    organization_id, actor_type, actor_user_id, action, entity_type, entity_id,
    outcome, metadata
  ) values (
    p_organization_id, 'user', (select auth.uid()), 'organization.assistant_line_set',
    'organization', p_organization_id, 'success',
    jsonb_build_object('line', p_line, 'previous', coalesce(previous, 'none'))
  );
  return p_line;
end;
$$;

revoke all on function public.set_assistant_line(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.set_assistant_line(uuid, text) to authenticated;
