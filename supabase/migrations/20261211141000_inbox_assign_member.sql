-- Allow inbox operators (owner, admin, sales) to assign an open conversation
-- to any eligible inbox member of the same organization, or unassign (null).
create or replace function public.inbox_assign_conversation(
  p_conversation_id uuid,
  p_assignee_user_id uuid default null
)
returns public.conversations
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.conversations;
  actor_role text;
  assignee_role text;
begin
  select * into target
  from public.conversations
  where id = p_conversation_id
  for update;

  actor_role := private.inbox_actor_role(target.organization_id);
  if target.id is null or actor_role is null then
    raise exception 'permission_denied' using errcode = '42501';
  end if;

  if target.status <> 'open' then
    raise exception 'conversation_closed' using errcode = '55000';
  end if;

  if p_assignee_user_id is not null then
    select m.role into assignee_role
    from public.memberships as m
    where m.organization_id = target.organization_id
      and m.user_id = p_assignee_user_id
      and m.role in ('owner', 'admin', 'sales');

    if assignee_role is null then
      raise exception 'invalid_assignee' using errcode = '22023';
    end if;

    update public.conversations
    set handoff_state = 'human',
        assigned_to = p_assignee_user_id,
        handoff_reason = coalesce(nullif(btrim(handoff_reason), ''), 'sales_requested'),
        handed_off_at = coalesce(handed_off_at, now()),
        sla_due_at = coalesce(sla_due_at, now() + interval '15 minutes'),
        assignment_version = assignment_version + 1
    where id = target.id
    returning * into target;

    -- Cancel any pending bot message so the agent stays silent after assignment.
    update public.messages
    set status = 'failed',
        body = '',
        citations = '[]'::jsonb,
        handoff = true
    where conversation_id = target.id
      and sender_type = 'bot'
      and status = 'pending';
  else
    update public.conversations
    set assigned_to = null,
        assignment_version = assignment_version + 1
    where id = target.id
    returning * into target;
  end if;

  insert into public.audit_events (
    organization_id, site_id, actor_type, actor_user_id, action, entity_type,
    entity_id, outcome, metadata
  ) values (
    target.organization_id, target.site_id, 'user', (select auth.uid()),
    'conversation.assigned', 'conversation', target.id, 'success',
    jsonb_build_object(
      'assignee_user_id', p_assignee_user_id,
      'version', target.assignment_version
    )
  );

  return target;
end;
$$;

revoke all on function public.inbox_assign_conversation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.inbox_assign_conversation(uuid, uuid) to authenticated;
