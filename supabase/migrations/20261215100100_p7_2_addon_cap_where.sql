-- P7.2 fix: the API roles run with pg-safeupdate, which refuses an UPDATE
-- without a WHERE clause. The settings table has one row; name it.
create or replace function public.platform_set_addon_cap(
  p_cap integer, p_reason_code text, p_justification text
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  staff_role text := private.require_platform_role(array['platform_admin', 'platform_billing']);
  previous integer;
begin
  if p_cap is null or p_cap not between 0 and 100 then
    raise exception 'platform_addon_cap_invalid' using errcode = '22023';
  end if;
  select addon_monthly_cap into previous from private.billing_settings where id for update;
  update private.billing_settings set addon_monthly_cap = p_cap, updated_at = clock_timestamp()
  where id;
  perform private.record_platform_action(staff_role, null, 'platform.addon_cap_set',
    'billing_settings', null, p_reason_code, p_justification,
    jsonb_build_object('addon_monthly_cap', previous),
    jsonb_build_object('addon_monthly_cap', p_cap));
  return p_cap;
end;
$$;
