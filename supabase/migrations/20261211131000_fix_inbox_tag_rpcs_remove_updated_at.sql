-- public.conversations does not have an updated_at column; update tags only.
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
  set tags = array_append(tags, cleaned)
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
  set tags = array_remove(tags, cleaned)
  where id = target.id
  returning tags into next_tags;

  return next_tags;
end;
$$;
