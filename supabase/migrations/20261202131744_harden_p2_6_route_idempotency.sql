-- Reject reuse of an idempotency key for a different route. A retry of the
-- exact same intent still returns the original decision.
create or replace function public.route_qualified_lead(
  p_qualification_id uuid,
  p_route text,
  p_idempotency_key text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.lead_qualifications;
  existing public.lead_route_decisions;
  decision_id uuid;
begin
  select * into target from public.lead_qualifications where id = p_qualification_id;
  if target.id is null or not (select private.has_organization_role(
    target.organization_id, array['owner', 'admin', 'editor', 'sales']
  )) then
    raise exception 'route_permission_denied' using errcode = '42501';
  end if;
  if p_route not in ('human', 'booking', 'quote_request', 'nurture', 'self_service')
    or not (target.allowed_routes ? p_route)
    or char_length(p_idempotency_key) not between 16 and 120
  then
    raise exception 'route_not_allowed' using errcode = '42501';
  end if;
  select * into existing from public.lead_route_decisions
    where qualification_id = target.id and idempotency_key = p_idempotency_key;
  if existing.id is not null then
    if existing.route <> p_route then
      raise exception 'route_idempotency_conflict' using errcode = '40001';
    end if;
    return existing.id;
  end if;
  insert into public.lead_route_decisions(
    organization_id, site_id, qualification_id, route, idempotency_key, requested_by
  ) values (
    target.organization_id, target.site_id, target.id, p_route, p_idempotency_key, auth.uid()
  ) returning id into decision_id;
  return decision_id;
end;
$$;

revoke all on function public.route_qualified_lead(uuid, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.route_qualified_lead(uuid, text, text) to authenticated;
