create or replace function private.assert_conversion_definition(p_definition jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  field jsonb;
  condition jsonb;
  option_item jsonb;
  step_item jsonb;
  field_id_item jsonb;
  action jsonb;
  field_id text;
  option_value text;
  seen_field_ids text[] := '{}';
  placed_field_ids text[] := '{}';
  seen_option_values text[];
begin
  if jsonb_typeof(p_definition) is distinct from 'object'
    or p_definition->>'contractVersion' is distinct from '1'
    or length(trim(coalesce(p_definition->>'title', ''))) not between 1 and 120
    or jsonb_typeof(p_definition->'fields') is distinct from 'array'
    or coalesce(jsonb_array_length(p_definition->'fields'), 0) not between 1 and 100
    or jsonb_typeof(p_definition->'steps') is distinct from 'array'
    or coalesce(jsonb_array_length(p_definition->'steps'), 0) not between 1 and 12
  then raise exception 'invalid_conversion_schema' using errcode = '22023'; end if;

  for field in select value from jsonb_array_elements(p_definition->'fields') loop
    field_id := field->>'id';
    if jsonb_typeof(field) is distinct from 'object'
      or field_id is null or field_id !~ '^[a-z][a-z0-9_]{1,49}$'
      or field_id = any(seen_field_ids)
      or field->>'type' not in ('text','textarea','email','phone','number','select','multi','date','file','consent')
      or length(trim(coalesce(field->>'label', ''))) not between 1 and 120
      or jsonb_typeof(field->'required') is distinct from 'boolean'
    then raise exception 'invalid_conversion_schema' using errcode = '22023'; end if;

    if field->>'type' in ('select','multi') then
      if jsonb_typeof(field->'options') is distinct from 'array'
        or coalesce(jsonb_array_length(field->'options'), 0) < 1
      then raise exception 'invalid_conversion_schema' using errcode = '22023'; end if;
      seen_option_values := '{}';
      for option_item in select value from jsonb_array_elements(field->'options') loop
        option_value := option_item->>'value';
        if option_value is null or option_value !~ '^[a-z][a-z0-9_]{1,49}$'
          or option_value = any(seen_option_values)
          or length(trim(coalesce(option_item->>'label', ''))) not between 1 and 80
        then raise exception 'invalid_conversion_schema' using errcode = '22023'; end if;
        seen_option_values := array_append(seen_option_values, option_value);
      end loop;
    end if;

    if field->>'type' = 'consent' and (
      jsonb_typeof(field->'consent') is distinct from 'object'
      or length(trim(coalesce(field->'consent'->>'purpose', ''))) not between 1 and 80
      or length(trim(coalesce(field->'consent'->>'text', ''))) not between 1 and 1000
      or length(trim(coalesce(field->'consent'->>'textVersion', ''))) not between 1 and 40
    ) then raise exception 'invalid_conversion_schema' using errcode = '22023'; end if;

    if field->>'type' = 'file' and (
      jsonb_typeof(field->'validations') is distinct from 'object'
      or jsonb_typeof(field->'validations'->'maxFileBytes') is distinct from 'number'
      or (field->'validations'->>'maxFileBytes')::bigint not between 1 and 52428800
      or jsonb_typeof(field->'validations'->'allowedMimeTypes') is distinct from 'array'
      or coalesce(jsonb_array_length(field->'validations'->'allowedMimeTypes'), 0) < 1
    ) then raise exception 'invalid_conversion_schema' using errcode = '22023'; end if;

    if field ? 'conditions' then
      if jsonb_typeof(field->'conditions') is distinct from 'array'
        then raise exception 'invalid_conversion_schema' using errcode = '22023'; end if;
      for condition in select value from jsonb_array_elements(field->'conditions') loop
        if not (condition->>'fieldId' = any(seen_field_ids))
          or condition->>'operator' not in ('equals','not_equals','contains','is_set')
          or (condition->>'operator' <> 'is_set' and jsonb_typeof(condition->'value') is distinct from 'string')
        then raise exception 'invalid_conversion_schema' using errcode = '22023'; end if;
      end loop;
    end if;
    seen_field_ids := array_append(seen_field_ids, field_id);
  end loop;

  for step_item in select value from jsonb_array_elements(p_definition->'steps') loop
    if jsonb_typeof(step_item) is distinct from 'object'
      or coalesce(step_item->>'id', '') !~ '^[a-z][a-z0-9_]{1,49}$'
      or length(trim(coalesce(step_item->>'title', ''))) not between 1 and 80
      or jsonb_typeof(step_item->'fieldIds') is distinct from 'array'
      or coalesce(jsonb_array_length(step_item->'fieldIds'), 0) < 1
    then raise exception 'invalid_conversion_schema' using errcode = '22023'; end if;
    for field_id_item in select value from jsonb_array_elements(step_item->'fieldIds') loop
      field_id := field_id_item #>> '{}';
      if jsonb_typeof(field_id_item) is distinct from 'string'
        or not (field_id = any(seen_field_ids)) or field_id = any(placed_field_ids)
      then raise exception 'invalid_conversion_schema' using errcode = '22023'; end if;
      placed_field_ids := array_append(placed_field_ids, field_id);
    end loop;
  end loop;
  if cardinality(placed_field_ids) <> cardinality(seen_field_ids)
    then raise exception 'invalid_conversion_schema' using errcode = '22023'; end if;

  action := p_definition->'successAction';
  if jsonb_typeof(action) is distinct from 'object'
    or action->>'type' not in ('message','redirect','handoff')
    or (action->>'type' in ('message','handoff') and length(trim(coalesce(action->>'message',''))) not between 1 and 500)
    or (action->>'type' = 'redirect' and coalesce(action->>'url','') !~ '^https://')
  then raise exception 'invalid_conversion_schema' using errcode = '22023'; end if;
end;
$$;

revoke all on function private.assert_conversion_definition(jsonb)
from public, anon, authenticated;
