begin;
\ir _support/seed_baseline.psql
select plan(16);

-- Start from "not chosen" whatever an earlier run on a shared stack left.
update public.organizations
set assistant_line = null, assistant_line_set_at = null
where id in ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001');

select ok(
  has_function_privilege('authenticated', 'public.set_assistant_line(uuid,text)', 'execute')
  and not has_function_privilege('anon', 'public.set_assistant_line(uuid,text)', 'execute'),
  'members call the RPC; anonymous callers cannot'
);

set local role authenticated;

-- Owner (allow).
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select is(
  (select assistant_line from public.organizations where id = 'a0000000-0000-4000-8000-000000000001'),
  null,
  'a new organization has not chosen a line'
);
select is(
  public.set_assistant_line('a0000000-0000-4000-8000-000000000001', 'ecommerce'),
  'ecommerce',
  'the owner chooses e-commerce'
);
select is(
  (select assistant_line || ':' || (assistant_line_set_at is not null)::text
   from public.organizations where id = 'a0000000-0000-4000-8000-000000000001'),
  'ecommerce:true',
  'the choice and its time are stored'
);
select throws_ok(
  $$ select public.set_assistant_line('a0000000-0000-4000-8000-000000000001', 'travel') $$,
  '22023', 'assistant_line_invalid',
  'an unknown line is refused'
);
select throws_ok(
  $$ update public.organizations set assistant_line = 'hospitality'
     where id = 'a0000000-0000-4000-8000-000000000001' $$,
  '42501', 'assistant_line_rpc_only',
  'even the owner cannot change the line with a direct update'
);
select results_eq(
  $$ update public.organizations set public_name = 'Tenant A'
     where id = 'a0000000-0000-4000-8000-000000000001' returning public_name $$,
  array['Tenant A'],
  'other organization settings still update directly'
);

-- Admin (allow).
set local request.jwt.claims = '{"sub":"a3333333-3333-4333-8333-333333333333","session_id":"a3333333-0000-4000-8000-000000000003"}';
select is(
  public.set_assistant_line('a0000000-0000-4000-8000-000000000001', 'hospitality'),
  'hospitality',
  'an admin changes the line later'
);

-- Editor, sales and viewer (deny).
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000004"}';
select throws_ok(
  $$ select public.set_assistant_line('a0000000-0000-4000-8000-000000000001', 'universal') $$,
  '42501', 'permission_denied',
  'an editor cannot choose the line'
);
set local request.jwt.claims = '{"sub":"a5555555-5555-4555-8555-555555555555","session_id":"a5555555-0000-4000-8000-000000000005"}';
select throws_ok(
  $$ select public.set_assistant_line('a0000000-0000-4000-8000-000000000001', 'universal') $$,
  '42501', 'permission_denied',
  'sales cannot choose the line'
);
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000002"}';
select throws_ok(
  $$ select public.set_assistant_line('a0000000-0000-4000-8000-000000000001', 'universal') $$,
  '42501', 'permission_denied',
  'a viewer cannot choose the line'
);
select is(
  (select assistant_line from public.organizations where id = 'a0000000-0000-4000-8000-000000000001'),
  'hospitality',
  'a viewer reads the chosen line of their own organization'
);

-- Other tenant and outsider (deny).
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001"}';
select throws_ok(
  $$ select public.set_assistant_line('a0000000-0000-4000-8000-000000000001', 'universal') $$,
  '42501', 'permission_denied',
  'another tenant owner cannot choose for Tenant A'
);
set local request.jwt.claims = '{"sub":"c1111111-1111-4111-8111-111111111111","session_id":"c1111111-0000-4000-8000-000000000001"}';
select throws_ok(
  $$ select public.set_assistant_line('a0000000-0000-4000-8000-000000000001', 'universal') $$,
  '42501', 'permission_denied',
  'a signed-in non-member cannot choose'
);

reset role;
select is(
  (select assistant_line from public.organizations where id = 'b0000000-0000-4000-8000-000000000001'),
  null,
  'Tenant B is untouched'
);
select is(
  (select string_agg(metadata ->> 'previous' || '>' || (metadata ->> 'line'), ',' order by occurred_at, metadata ->> 'line')
   from public.audit_events
   where action = 'organization.assistant_line_set'
     and organization_id = 'a0000000-0000-4000-8000-000000000001'
     and occurred_at = now()),
  'none>ecommerce,ecommerce>hospitality',
  'each change is audited with the previous line'
);

select * from finish();
rollback;
