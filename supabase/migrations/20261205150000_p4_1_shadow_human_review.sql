-- P4.1: site-scoped off/shadow/automatic delivery, immutable human review
-- evidence, deterministic edit diffs and pilot acceptance reporting.

alter table public.agents
  add column operation_mode text not null default 'automatic'
    check (operation_mode in ('off', 'shadow', 'automatic'));

create table public.shadow_reviews (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  site_id uuid not null references public.sites (id) on delete cascade,
  conversation_id uuid not null,
  visitor_message_id uuid not null references public.messages (id) on delete cascade,
  reply_message_id uuid not null unique references public.messages (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'edited', 'rejected')),
  draft_body text not null check (char_length(draft_body) between 1 and 4000),
  final_body text check (final_body is null or char_length(final_body) between 1 and 4000),
  citations jsonb not null default '[]'::jsonb check (jsonb_typeof(citations) = 'array'),
  prompt_version text check (prompt_version ~ '^[A-Za-z0-9][A-Za-z0-9_.-]{0,59}$'),
  tool_proposals jsonb not null default '[]'::jsonb
    check (jsonb_typeof(tool_proposals) = 'array' and jsonb_array_length(tool_proposals) <= 20),
  edit_diff jsonb,
  decision_reason text check (
    decision_reason is null or decision_reason in (
      'accepted', 'corrected', 'tone', 'unsafe', 'unsupported', 'irrelevant', 'duplicate', 'other'
    )
  ),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  unique (organization_id, id),
  foreign key (organization_id, conversation_id)
    references public.conversations (organization_id, id) on delete cascade,
  check (
    (status = 'pending' and final_body is null and edit_diff is null
      and decision_reason is null and decided_by is null and decided_at is null)
    or
    (status = 'sent' and final_body = draft_body and edit_diff = '{}'::jsonb
      and decision_reason is not null and decided_by is not null and decided_at is not null)
    or
    (status = 'edited' and final_body is distinct from draft_body and edit_diff is not null
      and decision_reason is not null and decided_by is not null and decided_at is not null)
    or
    (status = 'rejected' and final_body is null and edit_diff = '{}'::jsonb
      and decision_reason is not null and decided_by is not null and decided_at is not null)
  )
);

create index shadow_reviews_site_created_idx
  on public.shadow_reviews (organization_id, site_id, created_at desc);
create index shadow_reviews_pending_idx
  on public.shadow_reviews (organization_id, status, created_at)
  where status = 'pending';

insert into private.personal_data_inventory (table_name, category, erasure, note)
values ('shadow_reviews', 'channel', 'delete', 'AI draft, human final and edit evidence linked to a conversation');

alter table public.shadow_reviews enable row level security;
create policy shadow_reviews_select_manager
on public.shadow_reviews for select to authenticated
using ((select private.can_manage_inbox(organization_id)));

revoke all on table public.shadow_reviews from public, anon, authenticated, service_role;
grant select on table public.shadow_reviews to authenticated, service_role;
grant insert, update on table public.shadow_reviews to service_role;

create function private.shadow_edit_diff(p_draft text, p_final text)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  prefix_len integer := 0;
  suffix_len integer := 0;
  draft_len integer := char_length(p_draft);
  final_len integer := char_length(p_final);
begin
  while prefix_len < least(draft_len, final_len)
    and substr(p_draft, prefix_len + 1, 1) = substr(p_final, prefix_len + 1, 1)
  loop
    prefix_len := prefix_len + 1;
  end loop;
  while suffix_len < least(draft_len - prefix_len, final_len - prefix_len)
    and substr(p_draft, draft_len - suffix_len, 1) = substr(p_final, final_len - suffix_len, 1)
  loop
    suffix_len := suffix_len + 1;
  end loop;
  return jsonb_build_object(
    'prefix_length', prefix_len,
    'removed', substr(p_draft, prefix_len + 1, draft_len - prefix_len - suffix_len),
    'added', substr(p_final, prefix_len + 1, final_len - prefix_len - suffix_len),
    'suffix_length', suffix_len
  );
end;
$$;

create function public.set_agent_operation_mode(
  p_agent_id uuid,
  p_mode text,
  p_reason_code text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.agents;
  previous_mode text;
begin
  if p_mode not in ('off', 'shadow', 'automatic')
    or p_reason_code not in ('pilot_start', 'approved_automation', 'pause', 'incident', 'rollback') then
    raise exception 'invalid_agent_mode' using errcode = '22023';
  end if;
  select * into target from public.agents where id = p_agent_id for update;
  if target.id is null or not (select private.has_organization_role(
    target.organization_id,
    case when p_mode = 'automatic'
      then array['owner', 'admin']
      else array['owner', 'admin', 'editor'] end
  )) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  previous_mode := target.operation_mode;
  if previous_mode is distinct from p_mode then
    update public.agents
    set operation_mode = p_mode, updated_at = now()
    where id = target.id;
    perform private.write_row_audit(
      target.organization_id,
      'agent.operation_mode_changed',
      'agent',
      target.id,
      jsonb_build_object(
        'from_mode', previous_mode,
        'to_mode', p_mode,
        'reason_code', p_reason_code
      )
    );
  end if;
  return p_mode;
end;
$$;

create function public.stage_shadow_review(
  p_reply_message_id uuid,
  p_draft_body text,
  p_citations jsonb,
  p_prompt_version text,
  p_tool_proposals jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  reply public.messages;
  owner public.conversations;
  target_agent public.agents;
  existing public.shadow_reviews;
  created_id uuid;
begin
  if char_length(btrim(coalesce(p_draft_body, ''))) not between 1 and 4000
    or jsonb_typeof(coalesce(p_citations, '[]'::jsonb)) <> 'array'
    or jsonb_typeof(coalesce(p_tool_proposals, '[]'::jsonb)) <> 'array'
    or jsonb_array_length(coalesce(p_tool_proposals, '[]'::jsonb)) > 20 then
    raise exception 'invalid_shadow_review' using errcode = '22023';
  end if;
  select * into reply from public.messages
  where id = p_reply_message_id and role = 'assistant' and sender_type = 'bot'
  for update;
  select * into owner from public.conversations where id = reply.conversation_id;
  select * into target_agent from public.agents
  where organization_id = owner.organization_id and site_id = owner.site_id;
  if reply.id is null or owner.id is null or reply.status <> 'pending'
    or target_agent.operation_mode <> 'shadow' then
    raise exception 'shadow_review_conflict' using errcode = '40001';
  end if;
  select * into existing from public.shadow_reviews
  where reply_message_id = reply.id;
  if existing.id is not null then
    if existing.draft_body = btrim(p_draft_body)
      and existing.citations = coalesce(p_citations, '[]'::jsonb)
      and existing.tool_proposals = coalesce(p_tool_proposals, '[]'::jsonb) then
      return existing.id;
    end if;
    raise exception 'shadow_review_conflict' using errcode = '40001';
  end if;
  insert into public.shadow_reviews (
    organization_id, site_id, conversation_id, visitor_message_id,
    reply_message_id, draft_body, citations, prompt_version, tool_proposals
  ) values (
    owner.organization_id, owner.site_id, owner.id, reply.reply_to,
    reply.id, btrim(p_draft_body), coalesce(p_citations, '[]'::jsonb),
    p_prompt_version, coalesce(p_tool_proposals, '[]'::jsonb)
  ) returning id into created_id;
  perform private.write_row_audit(
    owner.organization_id, 'shadow_review.staged', 'shadow_review', created_id,
    jsonb_build_object(
      'site_id', owner.site_id,
      'tool_count', jsonb_array_length(coalesce(p_tool_proposals, '[]'::jsonb))
    )
  );
  return created_id;
end;
$$;

create function public.decide_shadow_review(
  p_review_id uuid,
  p_action text,
  p_final_body text,
  p_reason text
)
returns public.shadow_reviews
language plpgsql
security definer
set search_path = ''
as $$
declare
  review public.shadow_reviews;
  owner public.conversations;
  normalized_final text;
  target_status text;
begin
  if p_action not in ('send', 'edit_send', 'reject')
    or p_reason not in ('accepted', 'corrected', 'tone', 'unsafe', 'unsupported', 'irrelevant', 'duplicate', 'other') then
    raise exception 'invalid_shadow_decision' using errcode = '22023';
  end if;
  select * into review from public.shadow_reviews where id = p_review_id for update;
  select * into owner from public.conversations where id = review.conversation_id for update;
  if review.id is null or owner.id is null
    or not private.can_manage_inbox(review.organization_id) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  normalized_final := case when p_action = 'reject' then null else btrim(coalesce(p_final_body, '')) end;
  target_status := case p_action when 'send' then 'sent' when 'edit_send' then 'edited' else 'rejected' end;
  if p_action <> 'reject' and char_length(normalized_final) not between 1 and 4000 then
    raise exception 'invalid_shadow_decision' using errcode = '22023';
  end if;
  if p_action = 'send' and normalized_final <> review.draft_body then
    raise exception 'shadow_send_requires_draft' using errcode = '22023';
  end if;
  if p_action = 'edit_send' and normalized_final = review.draft_body then
    raise exception 'shadow_edit_requires_change' using errcode = '22023';
  end if;
  if review.status <> 'pending' then
    if review.status = target_status
      and review.final_body is not distinct from normalized_final
      and review.decision_reason = p_reason then
      return review;
    end if;
    raise exception 'shadow_review_conflict' using errcode = '40001';
  end if;
  if p_action = 'reject' then
    update public.messages
    set status = 'failed', body = '', citations = '[]'::jsonb, handoff = false,
        prompt_version = review.prompt_version
    where id = review.reply_message_id and status = 'pending';
  else
    update public.messages
    set status = 'completed', body = normalized_final, citations = review.citations,
        handoff = false, prompt_version = review.prompt_version
    where id = review.reply_message_id and status = 'pending';
    if not found then
      raise exception 'shadow_review_conflict' using errcode = '40001';
    end if;
    update public.conversations
    set last_message_at = clock_timestamp()
    where id = owner.id;
  end if;
  update public.shadow_reviews
  set status = target_status,
      final_body = normalized_final,
      edit_diff = case
        when p_action = 'edit_send' then private.shadow_edit_diff(draft_body, normalized_final)
        else '{}'::jsonb end,
      decision_reason = p_reason,
      decided_by = (select auth.uid()),
      decided_at = clock_timestamp()
  where id = review.id
  returning * into review;
  perform private.write_row_audit(
    review.organization_id, 'shadow_review.decided', 'shadow_review', review.id,
    jsonb_build_object(
      'decision', target_status,
      'reason_code', p_reason,
      'edited', p_action = 'edit_send'
    )
  );
  return review;
end;
$$;

create function public.shadow_review_report(
  p_site_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns table (
  pilot_conversations bigint,
  decided bigint,
  accepted bigint,
  edited bigint,
  rejected bigint,
  acceptance_rate numeric,
  edit_rate numeric,
  rejection_rate numeric,
  sample_ready boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_site public.sites;
begin
  select * into target_site from public.sites where id = p_site_id;
  if target_site.id is null or p_from is null or p_to is null or p_from >= p_to
    or not (select private.has_organization_role(
      target_site.organization_id, array['owner', 'admin', 'editor', 'sales']
    )) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  return query
  with counts as (
    select
      count(distinct conversation_id) filter (where status <> 'pending')::bigint as conversation_count,
      count(*) filter (where status <> 'pending')::bigint as total,
      count(*) filter (where status = 'sent')::bigint as sent_count,
      count(*) filter (where status = 'edited')::bigint as edited_count,
      count(*) filter (where status = 'rejected')::bigint as rejected_count
    from public.shadow_reviews
    where organization_id = target_site.organization_id and site_id = target_site.id
      and created_at >= p_from and created_at < p_to
  )
  select conversation_count, total, sent_count, edited_count, rejected_count,
    case when total = 0 then 0 else round(sent_count::numeric / total, 4) end,
    case when total = 0 then 0 else round(edited_count::numeric / total, 4) end,
    case when total = 0 then 0 else round(rejected_count::numeric / total, 4) end,
    conversation_count >= 100
  from counts;
end;
$$;

-- Hide shadow drafts and rejected candidates from the visitor. Only an
-- approved review becomes a completed assistant message.
create or replace function public.widget_conversation(
  p_widget_session_id uuid,
  p_limit integer
)
returns table (
  conversation_id uuid, summary text, summarized_through timestamptz,
  memory_consent boolean, message_id uuid, role text, client_message_id uuid,
  reply_to uuid, status text, body text, citations jsonb, handoff boolean,
  feedback smallint, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  visitor public.visitor_identities;
  conversation public.conversations;
begin
  if p_limit not between 1 and 200 then
    raise exception 'invalid_limit' using errcode = '22023';
  end if;
  visitor := private.session_visitor(p_widget_session_id);
  if visitor.id is null then
    raise exception 'session_not_bound' using errcode = '28000';
  end if;
  select * into conversation from public.conversations as open_one
  where open_one.organization_id = visitor.organization_id
    and open_one.visitor_id = visitor.id and open_one.status = 'open'
  order by open_one.last_message_at desc limit 1;
  if conversation.id is null then return; end if;
  return query
  select conversation.id, conversation.summary, conversation.summarized_through,
    visitor.memory_consent_at is not null,
    recent.id, recent.role, recent.client_message_id, recent.reply_to, recent.status,
    recent.body, recent.citations, recent.handoff, recent.feedback, recent.created_at
  from (
    select message.* from public.messages as message
    where message.organization_id = conversation.organization_id
      and message.conversation_id = conversation.id
      and not exists (
        select 1 from public.shadow_reviews as review
        where review.reply_message_id = message.id
          and review.status in ('pending', 'rejected')
      )
    order by message.created_at desc, message.role asc
    limit p_limit
  ) as recent
  order by recent.created_at, recent.role desc;
end;
$$;

revoke all on function private.shadow_edit_diff(text, text) from public;
revoke all on function public.set_agent_operation_mode(uuid, text, text) from public, anon, authenticated;
revoke all on function public.stage_shadow_review(uuid, text, jsonb, text, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.decide_shadow_review(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.shadow_review_report(uuid, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.set_agent_operation_mode(uuid, text, text) to authenticated;
grant execute on function public.stage_shadow_review(uuid, text, jsonb, text, jsonb) to service_role;
grant execute on function public.decide_shadow_review(uuid, text, text, text) to authenticated;
grant execute on function public.shadow_review_report(uuid, timestamptz, timestamptz) to authenticated;
