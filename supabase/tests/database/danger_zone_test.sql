begin;
\ir _support/seed_baseline.psql
select plan(9);

select ok(
  has_function_privilege('authenticated', 'public.purge_site_conversations(uuid,text)', 'execute')
  and not has_function_privilege('anon', 'public.purge_site_conversations(uuid,text)', 'execute'),
  'only signed-in members can call the purge function'
);

insert into public.visitor_identities (id, organization_id, site_id, secret_hash)
values ('a0000000-0000-4000-8000-000000000e01', 'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', repeat('d', 43));
insert into public.conversations (id, organization_id, site_id, visitor_id, visitor_message_count)
values
  ('a0000000-0000-4000-8000-000000000e11', 'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000000e01', 1),
  ('a0000000-0000-4000-8000-000000000e12', 'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000000e01', 2);

set local role authenticated;

-- Admin of tenant A (deny: owners only).
set local request.jwt.claims = '{"sub":"a3333333-3333-4333-8333-333333333333","session_id":"a3333333-0000-4000-8000-000000000003"}';
select throws_ok(
  $$ select public.purge_site_conversations('a0000000-0000-4000-8000-000000000101', 'Tenant A Main') $$,
  '42501', 'permission_denied',
  'an admin cannot purge conversations'
);

-- Editor of tenant A (deny).
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000004"}';
select throws_ok(
  $$ select public.purge_site_conversations('a0000000-0000-4000-8000-000000000101', 'Tenant A Main') $$,
  '42501', 'permission_denied',
  'an editor cannot purge conversations'
);

-- Owner of tenant B (deny: another tenant's site).
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001"}';
select throws_ok(
  $$ select public.purge_site_conversations('a0000000-0000-4000-8000-000000000101', 'Tenant A Main') $$,
  '42501', 'permission_denied',
  'another tenant''s owner cannot purge the site'
);

-- Owner of tenant A.
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select throws_ok(
  $$ select public.purge_site_conversations('a0000000-0000-4000-8000-000000000101', 'tenant a main') $$,
  '22023', 'confirmation_mismatch',
  'a wrong confirmation deletes nothing'
);
select is(
  (select count(*) from public.conversations where site_id = 'a0000000-0000-4000-8000-000000000101'
     and id in ('a0000000-0000-4000-8000-000000000e11', 'a0000000-0000-4000-8000-000000000e12')),
  2::bigint,
  'conversations stay after a refused purge'
);
select is(
  (select (public.purge_site_conversations('a0000000-0000-4000-8000-000000000101', ' Tenant A Main ')
     ->> 'conversations')::int >= 2),
  true,
  'the owner purges with the site name typed back'
);
select is(
  (select count(*) from public.conversations where site_id = 'a0000000-0000-4000-8000-000000000101'),
  0::bigint,
  'no conversation of the site is left'
);

reset role;
select is(
  (select count(*) from public.audit_events
   where action = 'privacy.site_conversations_purged'
     and entity_id = 'a0000000-0000-4000-8000-000000000101'),
  1::bigint,
  'the purge is written to the audit log'
);

select * from finish();
rollback;
