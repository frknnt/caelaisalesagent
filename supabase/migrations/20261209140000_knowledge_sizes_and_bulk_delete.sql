-- Knowledge list like ChatLab's Training page: the size of each source's
-- current version, and deleting several sources at once.

-- Security invoker: RLS on chunks and sources decides what a member sees.
create function public.knowledge_source_sizes(p_organization_id uuid)
returns table (source_id uuid, character_count bigint, chunk_count bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.id, coalesce(sum(char_length(c.content)), 0)::bigint, count(c.id)
  from public.knowledge_sources s
  left join public.chunks c
    on c.source_id = s.id and c.version_id = s.current_version_id
  where s.organization_id = p_organization_id
  group by s.id;
$$;

revoke all on function public.knowledge_source_sizes(uuid) from public, anon;
grant execute on function public.knowledge_source_sizes(uuid) to authenticated, service_role;

-- Deletes sources of one organization; versions, documents, chunks and jobs
-- go with them by cascade. A source a saved agent version still lists cannot
-- go (that version could be restored), so the whole call is refused and the
-- member disables it instead. Returns the stored files to remove.
create function public.delete_knowledge_sources(
  p_organization_id uuid,
  p_source_ids uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  targets uuid[];
  paths text[];
  n integer;
begin
  if not (select private.has_organization_role(p_organization_id, array['owner', 'admin', 'editor'])) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  if p_source_ids is null or cardinality(p_source_ids) = 0 or cardinality(p_source_ids) > 100 then
    raise exception 'knowledge_selection_invalid' using errcode = '22023';
  end if;

  select coalesce(array_agg(s.id), '{}') into targets
  from public.knowledge_sources s
  where s.organization_id = p_organization_id and s.id = any(p_source_ids);
  if cardinality(targets) <> cardinality(array(select distinct unnest(p_source_ids))) then
    raise exception 'knowledge_source_not_found' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.agent_version_sources v where v.source_id = any(targets)
  ) then
    raise exception 'knowledge_source_in_use' using errcode = '23503';
  end if;

  select coalesce(array_agg(d.storage_path) filter (where d.storage_path is not null), '{}')
  into paths
  from public.documents d
  where d.organization_id = p_organization_id and d.source_id = any(targets);

  delete from public.knowledge_sources s
  where s.organization_id = p_organization_id and s.id = any(targets);
  get diagnostics n = row_count;

  perform private.write_row_audit(p_organization_id, 'knowledge.sources_deleted',
    'organization', p_organization_id, jsonb_build_object('sources', n));
  return jsonb_build_object('deleted', n, 'storage_paths', to_jsonb(paths));
end;
$$;

revoke all on function public.delete_knowledge_sources(uuid, uuid[]) from public, anon, service_role;
grant execute on function public.delete_knowledge_sources(uuid, uuid[]) to authenticated;
