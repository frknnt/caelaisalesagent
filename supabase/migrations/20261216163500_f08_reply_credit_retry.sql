create or replace function public.consume_reply_credits(p_reply_id uuid, p_model text)
returns table(outcome text, credits integer, used bigint, hard_limit bigint)
language plpgsql security definer set search_path = '' as $$
declare
  reply public.messages;
  rate integer;
  result record;
begin
  -- Serialize retries of the same reply before the ledger lookup. The
  -- tenant lock in consume_entitlement still protects distinct replies.
  select * into reply from public.messages m
  where m.id = p_reply_id and m.role = 'assistant' and m.sender_type = 'bot'
  for no key update;
  if not found then
    return query select 'not_found'::text, null::integer, null::bigint, null::bigint;
    return;
  end if;
  rate := private.model_credit_rate(p_model, clock_timestamp());
  if rate is null then
    return query select 'unknown_model'::text, null::integer, null::bigint, null::bigint;
    return;
  end if;
  select * into result from private.consume_entitlement(reply.organization_id, 'credits', rate,
    'credits:reply:' || reply.id::text, 'reply', reply.id::text, clock_timestamp(), true);
  return query select result.outcome, rate, result.used, result.hard_limit;
end;
$$;
