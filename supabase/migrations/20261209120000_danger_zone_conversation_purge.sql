-- Danger zone: an owner deletes every conversation of one site at once.
-- The same erasure as a data subject request runs, so messages, forms, lead
-- qualifications and their connector rows go together and analytics keep their
-- counts without pointing at a person. The site name must be typed back.

create function public.purge_site_conversations(
  p_site_id uuid,
  p_confirmation text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.sites;
  doomed uuid[];
  erased jsonb;
begin
  select * into target from public.sites where id = p_site_id;
  if target.id is null
    or not (select private.has_organization_role(target.organization_id, array['owner'])) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  if p_confirmation is null or btrim(p_confirmation) <> target.name then
    raise exception 'confirmation_mismatch' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('cael.retention:' || target.organization_id::text, 0));
  select coalesce(array_agg(c.id), '{}') into doomed
  from public.conversations c
  where c.organization_id = target.organization_id and c.site_id = target.id;

  erased := private.erase_subjects(target.organization_id, '{}', doomed, '{}');
  perform private.write_row_audit(target.organization_id, 'privacy.site_conversations_purged',
    'site', target.id,
    jsonb_build_object('conversations', coalesce((erased ->> 'conversations')::int, 0)));
  return jsonb_build_object(
    'conversations', coalesce((erased ->> 'conversations')::int, 0),
    'messages', coalesce((erased ->> 'messages')::int, 0),
    'lead_qualifications', coalesce((erased ->> 'lead_qualifications')::int, 0));
end;
$$;

revoke all on function public.purge_site_conversations(uuid, text) from public, anon, service_role;
grant execute on function public.purge_site_conversations(uuid, text) to authenticated;
