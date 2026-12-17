begin;
\ir _support/seed_baseline.psql
select plan(14);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  '00000000-0000-0000-0000-000000000000',
  'a5555555-5555-4555-8555-555555555555', 'authenticated', 'authenticated',
  'sales-a@example.test', extensions.crypt('CaelTest!2026', extensions.gen_salt('bf')),
  now(), '{"provider":"email","providers":["email"]}',
  '{"display_name":"Tenant A Sales"}', now(), now()
) on conflict (id) do nothing;
insert into public.memberships (organization_id, user_id, role)
values ('a0000000-0000-4000-8000-000000000001', 'a5555555-5555-4555-8555-555555555555', 'sales')
on conflict (organization_id, user_id) do update set role = excluded.role;

insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after, refreshed_at)
values
  ('a1111111-0000-4000-8000-000000000001', 'a1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a2222222-0000-4000-8000-000000000002', 'a2222222-2222-4222-8222-222222222222', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('a5555555-0000-4000-8000-000000000005', 'a5555555-5555-4555-8555-555555555555', now(), now(), 'aal1', now() + interval '1 day', now()),
  ('b1111111-0000-4000-8000-000000000001', 'b1111111-1111-4111-8111-111111111111', now(), now(), 'aal1', now() + interval '1 day', now())
on conflict (id) do update set not_after = excluded.not_after, user_id = excluded.user_id;

insert into public.site_keys (id, organization_id, site_id, public_key, environment)
values ('a0000000-0000-4000-8000-000000000701', 'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', 'cael_pk_a0000000000000000000000000000701', 'production');
insert into public.visitor_identities (id, organization_id, site_id, secret_hash)
values
  ('a0000000-0000-4000-8000-000000000721', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', repeat('j', 43)),
  ('a0000000-0000-4000-8000-000000000722', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', repeat('k', 43));
insert into public.conversations (id, organization_id, site_id, visitor_id, visitor_message_count)
values
  ('a0000000-0000-4000-8000-000000000731', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000000721', 1),
  ('a0000000-0000-4000-8000-000000000732', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000000722', 1);
insert into public.messages (id, organization_id, conversation_id, role, sender_type, client_message_id, body)
values ('a0000000-0000-4000-8000-000000000741', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000731', 'visitor', 'visitor', 'a0000000-0000-4000-8000-000000000751', 'Merhaba');
insert into public.messages (id, organization_id, conversation_id, role, sender_type, reply_to, status, attempts, claimed_at)
values ('a0000000-0000-4000-8000-000000000743', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000731', 'assistant', 'bot', 'a0000000-0000-4000-8000-000000000741', 'pending', 1, now());
update public.conversations set status = 'closed' where id = 'a0000000-0000-4000-8000-000000000732';

select ok(not has_function_privilege('anon', 'public.inbox_assign_conversation(uuid, uuid)', 'execute'),
  'anon cannot assign conversations');
select ok(has_function_privilege('authenticated', 'public.inbox_assign_conversation(uuid, uuid)', 'execute'),
  'signed-in users reach the RPC, which checks the role itself');

set local role authenticated;

-- Deny: viewer, other tenant, outsider assignee, viewer assignee, closed conversation.
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000002"}';
select throws_ok($$select public.inbox_assign_conversation('a0000000-0000-4000-8000-000000000731', 'a5555555-5555-4555-8555-555555555555')$$,
  '42501', 'permission_denied', 'viewer cannot assign');
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001"}';
select throws_ok($$select public.inbox_assign_conversation('a0000000-0000-4000-8000-000000000731', 'b1111111-1111-4111-8111-111111111111')$$,
  '42501', 'permission_denied', 'another tenant cannot assign');

set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select throws_ok($$select public.inbox_assign_conversation('a0000000-0000-4000-8000-000000000731', 'b1111111-1111-4111-8111-111111111111')$$,
  '22023', 'invalid_assignee', 'a member of another tenant cannot be assigned');
select throws_ok($$select public.inbox_assign_conversation('a0000000-0000-4000-8000-000000000731', 'a2222222-2222-4222-8222-222222222222')$$,
  '22023', 'invalid_assignee', 'a viewer cannot be assigned');
select throws_ok($$select public.inbox_assign_conversation('a0000000-0000-4000-8000-000000000732', 'a5555555-5555-4555-8555-555555555555')$$,
  '55000', 'conversation_closed', 'a closed conversation cannot be assigned');

-- Allow: owner assigns sales, which silences the bot and writes an audit row.
select is((select assigned_to || ':' || handoff_state from public.inbox_assign_conversation(
  'a0000000-0000-4000-8000-000000000731', 'a5555555-5555-4555-8555-555555555555')),
  'a5555555-5555-4555-8555-555555555555:human', 'owner assigns a sales member and the human takes over');
select is((select status from public.messages where id = 'a0000000-0000-4000-8000-000000000743'),
  'failed', 'assignment cancels the pending bot reply');

-- Allow: sales reassigns to the owner, then unassigns.
set local request.jwt.claims = '{"sub":"a5555555-5555-4555-8555-555555555555","session_id":"a5555555-0000-4000-8000-000000000005"}';
select is((select assigned_to from public.inbox_assign_conversation(
  'a0000000-0000-4000-8000-000000000731', 'a1111111-1111-4111-8111-111111111111')),
  'a1111111-1111-4111-8111-111111111111'::uuid, 'sales can hand the conversation to the owner');
select is((select assigned_to from public.inbox_assign_conversation(
  'a0000000-0000-4000-8000-000000000731', null)), null::uuid, 'unassigning clears the assignee');
select is((select handoff_state from public.conversations where id = 'a0000000-0000-4000-8000-000000000731'),
  'human', 'an unassigned conversation stays with humans, so the bot does not resume');
select is((select assignment_version::int from public.conversations where id = 'a0000000-0000-4000-8000-000000000731'),
  3, 'each assignment bumps the version');

set local role postgres;
select is((select count(*)::int from public.audit_events
  where entity_id = 'a0000000-0000-4000-8000-000000000731' and action = 'conversation.assigned'), 3,
  'every assignment is audited');

select * from finish();
rollback;
