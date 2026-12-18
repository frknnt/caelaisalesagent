-- Inside a security definer function current_user is the function owner, so
-- the service role was never recognised and the widget server always read every
-- plan flag as off. The caller's role comes from the request claims instead.
create or replace function public.plan_features(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.role() is distinct from 'service_role'
    and not private.is_organization_member(p_organization_id) then
    raise exception 'plan_features_access_denied' using errcode = '42501';
  end if;
  return private.plan_features(p_organization_id);
end;
$$;
