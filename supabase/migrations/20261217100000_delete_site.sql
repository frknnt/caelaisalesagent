-- A representative is one site and the agent on it. An owner can delete it for
-- good: training data, conversations, leads and files. The site name must be
-- typed back. Plan slots are released by the existing delete triggers.

-- Onboarding evidence stays frozen against direct changes, but has to go when
-- its site (or organisation) is deleted through a foreign key cascade.
create or replace function private.reject_onboarding_evidence_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  raise exception 'onboarding_evidence_immutable' using errcode = '55000';
end;
$$;

-- Started experiments reference a conversion schema with "on delete restrict",
-- so delete_site removes them before the site and names the site it is deleting.
create or replace function private.guard_experiment_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    -- Tenant or site deletion cascades (trigger depth > 1); direct deletes are frozen.
    if old.status <> 'draft' and pg_trigger_depth() = 1
      and current_setting('cael.deleting_site', true) is distinct from old.site_id::text then
      raise exception 'experiment_version_frozen' using errcode = '55000';
    end if;
    return old;
  end if;
  if old.status <> 'draft' and (
    new.organization_id, new.site_id, new.experiment_key, new.version, new.name, new.hypothesis,
    new.schema_id, new.target_field_key, new.primary_metric, new.secondary_metrics,
    new.min_sample_per_variant, new.assignment_salt, new.config_hash, new.started_at, new.created_by
  ) is distinct from (
    old.organization_id, old.site_id, old.experiment_key, old.version, old.name, old.hypothesis,
    old.schema_id, old.target_field_key, old.primary_metric, old.secondary_metrics,
    old.min_sample_per_variant, old.assignment_salt, old.config_hash, old.started_at, old.created_by
  ) then
    raise exception 'experiment_version_frozen' using errcode = '55000';
  end if;
  if new.status is distinct from old.status and not (
    (old.status = 'draft' and new.status = 'running')
    or (old.status = 'running' and new.status in ('paused','rolled_back','completed'))
    or (old.status = 'paused' and new.status in ('running','rolled_back','completed'))
  ) then
    raise exception 'experiment_transition_invalid' using errcode = '55000';
  end if;
  if old.status in ('rolled_back','completed') then
    raise exception 'experiment_version_frozen' using errcode = '55000';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create function public.delete_site(p_site_id uuid, p_confirmation text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.sites;
  files jsonb;
  visitors uuid[];
  conversations uuid[];
  sessions uuid[];
  configs uuid[];
  qualifications uuid[];
  opportunities uuid[];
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
  perform 1 from public.sites where id = target.id for update;

  -- SQL cannot remove stored objects; the caller does it with these paths.
  select coalesce(jsonb_agg(jsonb_build_object('bucket', f.bucket, 'path', f.path)), '[]')
  into files
  from (
    select d.storage_bucket as bucket, d.storage_path as path
    from public.documents d
    where d.site_id = target.id and d.storage_path is not null
    union
    select 'brand-assets', p.path
    from public.brand_kits k
    cross join lateral (values (k.logo_path), (k.icon_path)) as p(path)
    where k.site_id = target.id and p.path is not null
  ) f;

  select coalesce(array_agg(v.id), '{}') into visitors
  from public.visitor_identities v where v.site_id = target.id;
  select coalesce(array_agg(c.id), '{}') into conversations
  from public.conversations c where c.site_id = target.id;
  select coalesce(array_agg(s.id), '{}') into sessions
  from public.conversion_sessions s where s.site_id = target.id;
  erased := private.erase_subjects(target.organization_id, visitors, conversations, sessions);

  -- The rest is held by "on delete restrict" foreign keys, so it goes first.
  select coalesce(array_agg(id), '{}') into configs
  from public.connector_configs where site_id = target.id;
  select coalesce(array_agg(id), '{}') into qualifications
  from public.lead_qualifications where site_id = target.id;
  select coalesce(array_agg(id), '{}') into opportunities
  from public.crm_opportunities
  where site_id = target.id or connector_config_id = any(configs)
    or qualification_id = any(qualifications);

  delete from public.connector_jobs
  where connector_config_id = any(configs) or qualification_id = any(qualifications);
  delete from public.external_appointments
  where connector_config_id = any(configs) or qualification_id = any(qualifications);
  delete from public.external_lead_links
  where connector_config_id = any(configs) or qualification_id = any(qualifications);
  delete from public.crm_outcome_events where opportunity_id = any(opportunities);
  delete from public.crm_conflicts where opportunity_id = any(opportunities);
  delete from public.crm_opportunities where id = any(opportunities);
  delete from public.crm_lost_reasons where connector_config_id = any(configs);

  perform set_config('cael.deleting_site', target.id::text, true);
  delete from public.experiments where site_id = target.id;
  perform set_config('cael.deleting_site', '', true);

  delete from public.instant_result_deliveries where site_id = target.id;
  delete from public.instant_result_shares where site_id = target.id;
  delete from public.instant_results where site_id = target.id;
  delete from public.conversion_completion_events where site_id = target.id;
  delete from public.conversion_sessions where site_id = target.id;
  delete from public.agent_publication_events where site_id = target.id;
  delete from public.agent_version_sources where site_id = target.id;

  delete from public.sites where id = target.id;

  perform private.write_row_audit(target.organization_id, 'site.deleted', 'site', target.id,
    jsonb_build_object('conversations', coalesce((erased ->> 'conversations')::int, 0)));
  return jsonb_build_object(
    'conversations', coalesce((erased ->> 'conversations')::int, 0),
    'files', files);
end;
$$;

revoke all on function public.delete_site(uuid, text) from public, anon, service_role;
grant execute on function public.delete_site(uuid, text) to authenticated;
