-- 20261211130000 relaxed inbox_takeover so operators can claim unassigned
-- human conversations, but it renamed the audit action and dropped the handoff
-- and SLA e-mails. Keep the relaxation and restore both.
create or replace function public.inbox_takeover(
  p_conversation_id uuid,
  p_expected_version bigint,
  p_reason text,
  p_sla_minutes integer default 15
)
returns public.conversations
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.conversations;
  actor_role text;
begin
  if p_reason is null or p_reason !~ '^[a-z][a-z0-9_.-]{1,63}$'
    or p_sla_minutes not between 1 and 1440 then
    raise exception 'invalid_handoff' using errcode = '22023';
  end if;
  select * into target from public.conversations where id = p_conversation_id for update;
  actor_role := private.inbox_actor_role(target.organization_id);
  if target.id is null or actor_role is null then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  if target.status <> 'open' then
    raise exception 'conversation_closed' using errcode = '55000';
  end if;
  if target.assignment_version <> p_expected_version
    or (
      target.handoff_state = 'human'
      and target.assigned_to is not null
      and target.assigned_to <> (select auth.uid())
    ) then
    raise exception 'assignment_conflict' using errcode = '40001';
  end if;

  update public.conversations
  set handoff_state = 'human',
      assigned_to = (select auth.uid()),
      handoff_reason = coalesce(nullif(btrim(handoff_reason), ''), p_reason),
      handed_off_at = coalesce(handed_off_at, now()),
      sla_due_at = coalesce(sla_due_at, now() + make_interval(mins => p_sla_minutes)),
      assignment_version = assignment_version + 1
  where id = target.id
  returning * into target;

  -- A late model worker must not publish after a representative has taken over.
  update public.messages
  set status = 'failed',
      body = '',
      citations = '[]'::jsonb,
      handoff = true
  where conversation_id = target.id
    and sender_type = 'bot'
    and status = 'pending';

  insert into public.audit_events (
    organization_id, site_id, actor_type, actor_user_id, action, entity_type,
    entity_id, outcome, metadata
  ) values (
    target.organization_id, target.site_id, 'user', (select auth.uid()),
    'conversation.takeover', 'conversation', target.id, 'success',
    jsonb_build_object('reason_code', p_reason, 'assignment_version', target.assignment_version)
  );
  perform private.queue_inbox_email(target, 'handoff', now());
  perform private.queue_inbox_email(target, 'sla_reminder', target.sla_due_at);
  return target;
end;
$$;
