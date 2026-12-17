-- ChatLab's Corrections: a member corrects one assistant answer from a chat
-- log. The correction is an FAQ source (question = the visitor message the
-- answer replied to, answer = the member's text), which goes through the same
-- ingestion and human approval as any source. This table links the two.

create table public.knowledge_corrections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  site_id uuid not null references public.sites (id) on delete cascade,
  -- The corrected answer; it may later be erased with the conversation.
  message_id uuid references public.messages (id) on delete set null,
  conversation_id uuid references public.conversations (id) on delete set null,
  source_id uuid not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (organization_id, source_id)
    references public.knowledge_sources (organization_id, id) on delete cascade,
  unique (source_id)
);

create index knowledge_corrections_site_created_idx
  on public.knowledge_corrections (organization_id, site_id, created_at desc);
create index knowledge_corrections_message_idx
  on public.knowledge_corrections (message_id) where message_id is not null;
create index knowledge_corrections_conversation_idx
  on public.knowledge_corrections (conversation_id) where conversation_id is not null;
create index knowledge_corrections_created_by_idx
  on public.knowledge_corrections (created_by) where created_by is not null;

alter table public.knowledge_corrections enable row level security;

revoke all on public.knowledge_corrections from anon, authenticated;
grant select on public.knowledge_corrections to authenticated;
grant all on public.knowledge_corrections to service_role;

create policy knowledge_corrections_select_member
on public.knowledge_corrections for select to authenticated
using ((select private.is_organization_member(organization_id)));

-- Links a correction once its FAQ source exists. Owners, admins and editors
-- only; the message must be an assistant answer of the same organization and
-- site, the source an FAQ source of that site.
create function public.record_knowledge_correction(
  p_message_id uuid,
  p_source_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_message record;
  v_source record;
  v_id uuid;
begin
  select m.organization_id, m.conversation_id, c.site_id
  into v_message
  from public.messages m
  join public.conversations c on c.id = m.conversation_id
  where m.id = p_message_id and m.role = 'assistant';
  if not found then
    raise exception 'correction_message_not_found' using errcode = '42501';
  end if;
  if not (select private.has_organization_role(v_message.organization_id, array['owner', 'admin', 'editor'])) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  select s.organization_id, s.site_id into v_source
  from public.knowledge_sources s
  where s.id = p_source_id and s.source_type = 'faq';
  if not found
    or v_source.organization_id <> v_message.organization_id
    or v_source.site_id <> v_message.site_id then
    raise exception 'correction_source_invalid' using errcode = '22023';
  end if;

  insert into public.knowledge_corrections (
    organization_id, site_id, message_id, conversation_id, source_id, created_by
  ) values (
    v_message.organization_id, v_message.site_id, p_message_id,
    v_message.conversation_id, p_source_id, (select auth.uid())
  )
  on conflict (source_id) do update set source_id = excluded.source_id
  returning id into v_id;

  perform private.write_row_audit(v_message.organization_id, 'knowledge.correction_recorded',
    'knowledge_correction', v_id, '{}'::jsonb);
  return v_id;
end;
$$;

revoke all on function public.record_knowledge_correction(uuid, uuid) from public, anon, service_role;
grant execute on function public.record_knowledge_correction(uuid, uuid) to authenticated;
