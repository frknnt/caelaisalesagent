-- 1) Allow inbox operators to claim unassigned human-handoff conversations.
--    Still raises assignment_conflict (40001) if another operator already holds it.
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
    'conversation.taken_over', 'conversation', target.id, 'success',
    jsonb_build_object('reason', p_reason, 'version', target.assignment_version)
  );

  return target;
end;
$$;

-- 2) Conversation tags for inbox triage.
alter table public.conversations
  add column if not exists tags text[];
alter table public.conversations alter column tags set default '{}';
update public.conversations set tags = default where tags is null;
alter table public.conversations alter column tags set not null;

create or replace function public.inbox_add_tag(
  p_conversation_id uuid,
  p_tag text
)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.conversations;
  actor_role text;
  cleaned text;
  next_tags text[];
begin
  cleaned := regexp_replace(btrim(coalesce(p_tag, '')), '\s+', ' ', 'g');
  if char_length(cleaned) < 1 or char_length(cleaned) > 40 then
    raise exception 'invalid_tag' using errcode = '22023';
  end if;

  select * into target from public.conversations where id = p_conversation_id for update;
  actor_role := private.inbox_actor_role(target.organization_id);
  if target.id is null or actor_role is null then
    raise exception 'permission_denied' using errcode = '42501';
  end if;

  if cleaned = any(target.tags) then
    return target.tags;
  end if;

  if coalesce(array_length(target.tags, 1), 0) >= 12 then
    raise exception 'tag_limit_reached' using errcode = '22023';
  end if;

  update public.conversations
  set tags = array_append(tags, cleaned),
      updated_at = now()
  where id = target.id
  returning tags into next_tags;

  return next_tags;
end;
$$;

create or replace function public.inbox_remove_tag(
  p_conversation_id uuid,
  p_tag text
)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.conversations;
  actor_role text;
  cleaned text;
  next_tags text[];
begin
  cleaned := regexp_replace(btrim(coalesce(p_tag, '')), '\s+', ' ', 'g');
  select * into target from public.conversations where id = p_conversation_id for update;
  actor_role := private.inbox_actor_role(target.organization_id);
  if target.id is null or actor_role is null then
    raise exception 'permission_denied' using errcode = '42501';
  end if;

  update public.conversations
  set tags = array_remove(tags, cleaned),
      updated_at = now()
  where id = target.id
  returning tags into next_tags;

  return next_tags;
end;
$$;

revoke all on function public.inbox_add_tag(uuid, text) from public, anon, authenticated;
revoke all on function public.inbox_remove_tag(uuid, text) from public, anon, authenticated;
grant execute on function public.inbox_add_tag(uuid, text) to authenticated;
grant execute on function public.inbox_remove_tag(uuid, text) to authenticated;
