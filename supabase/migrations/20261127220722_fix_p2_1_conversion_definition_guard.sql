create or replace function private.assert_conversion_definition(p_definition jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if jsonb_typeof(p_definition) is distinct from 'object'
    or p_definition->>'contractVersion' is distinct from '1'
    or jsonb_typeof(p_definition->'fields') is distinct from 'array'
    or coalesce(jsonb_array_length(p_definition->'fields'), 0) < 1
    or jsonb_typeof(p_definition->'steps') is distinct from 'array'
    or coalesce(jsonb_array_length(p_definition->'steps'), 0) < 1
    or jsonb_typeof(p_definition->'successAction') is distinct from 'object'
  then
    raise exception 'invalid_conversion_schema' using errcode = '22023';
  end if;
end;
$$;

revoke all on function private.assert_conversion_definition(jsonb)
from public, anon, authenticated;
