-- Conversation priority for inbox triage ('urgent', 'high', 'normal', 'low').
alter table public.conversations
  add column if not exists priority text
    check (priority in ('urgent', 'high', 'normal', 'low'));
alter table public.conversations alter column priority set default 'normal';
update public.conversations set priority = default where priority is null;
alter table public.conversations alter column priority set not null;

create or replace function public.inbox_set_priority(
  p_conversation_id uuid,
  p_priority text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.conversations;
  actor_role text;
begin
  if p_priority is null or p_priority not in ('urgent', 'high', 'normal', 'low') then
    raise exception 'invalid_priority' using errcode = '22023';
  end if;

  select * into target from public.conversations where id = p_conversation_id for update;
  actor_role := private.inbox_actor_role(target.organization_id);
  if target.id is null or actor_role is null then
    raise exception 'permission_denied' using errcode = '42501';
  end if;

  update public.conversations
  set priority = p_priority
  where id = target.id;

  return p_priority;
end;
$$;

revoke all on function public.inbox_set_priority(uuid, text) from public, anon, authenticated;
grant execute on function public.inbox_set_priority(uuid, text) to authenticated;
