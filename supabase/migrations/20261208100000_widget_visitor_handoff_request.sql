-- The visitor pressed "Bir kişiyle görüş" in the widget: their open
-- conversation goes to the team as a human handoff, the same way the agent's
-- own request does (P1.5), with the visitor as the reason. Service role only;
-- the widget route calls it after checking the widget session.

create or replace function public.widget_request_human_handoff(
  p_widget_session_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  visitor public.visitor_identities;
  target public.conversations;
begin
  visitor := private.session_visitor(p_widget_session_id);
  if visitor.id is null then
    raise exception 'session_not_bound' using errcode = '28000';
  end if;

  select * into target from public.conversations as open_one
  where open_one.organization_id = visitor.organization_id
    and open_one.visitor_id = visitor.id and open_one.status = 'open'
  order by open_one.last_message_at desc limit 1
  for update;
  -- Nothing written yet: there is no conversation for the team to take over.
  if target.id is null then return 'no_conversation'; end if;
  if target.handoff_state = 'human' then return 'already_human'; end if;

  update public.conversations
  set handoff_state = 'human', assigned_to = null,
      handoff_reason = 'visitor_requested', handed_off_at = now(),
      sla_due_at = now() + interval '15 minutes',
      assignment_version = assignment_version + 1
  where id = target.id returning * into target;

  insert into public.audit_events (
    organization_id, site_id, actor_type, action, entity_type, entity_id,
    outcome, metadata
  ) values (target.organization_id, target.site_id, 'system',
    'conversation.handoff_requested', 'conversation', target.id, 'success',
    jsonb_build_object('reason_code', 'visitor_requested', 'source', 'widget',
      'assignment_version', target.assignment_version));

  perform private.queue_inbox_email(target, 'handoff', now());
  perform private.queue_inbox_email(target, 'sla_reminder', target.sla_due_at);
  return 'requested';
end;
$$;

revoke all on function public.widget_request_human_handoff(uuid)
  from public, anon, authenticated;
grant execute on function public.widget_request_human_handoff(uuid)
  to service_role;
