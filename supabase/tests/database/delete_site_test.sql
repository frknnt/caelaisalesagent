begin;
\ir _support/seed_baseline.psql
select plan(11);

select ok(
  has_function_privilege('authenticated', 'public.delete_site(uuid,text)', 'execute')
  and not has_function_privilege('anon', 'public.delete_site(uuid,text)', 'execute'),
  'only signed-in members can call delete_site'
);

insert into public.visitor_identities (id, organization_id, site_id, secret_hash)
values ('a0000000-0000-4000-8000-000000000d01', 'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', repeat('e', 43));
insert into public.conversations (id, organization_id, site_id, visitor_id, visitor_message_count)
values ('a0000000-0000-4000-8000-000000000d11', 'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000000d01', 1);

set local role authenticated;

set local request.jwt.claims = '{"sub":"a3333333-3333-4333-8333-333333333333","session_id":"a3333333-0000-4000-8000-000000000003"}';
select throws_ok(
  $$ select public.delete_site('a0000000-0000-4000-8000-000000000101', 'Tenant A Main') $$,
  '42501', 'permission_denied', 'an admin cannot delete a site');

set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000004"}';
select throws_ok(
  $$ select public.delete_site('a0000000-0000-4000-8000-000000000101', 'Tenant A Main') $$,
  '42501', 'permission_denied', 'an editor cannot delete a site');

set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001"}';
select throws_ok(
  $$ select public.delete_site('a0000000-0000-4000-8000-000000000101', 'Tenant A Main') $$,
  '42501', 'permission_denied', 'another tenant''s owner cannot delete the site');

set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select throws_ok(
  $$ select public.delete_site('a0000000-0000-4000-8000-000000000101', 'tenant a main') $$,
  '22023', 'confirmation_mismatch', 'a wrong name deletes nothing');
select is(
  (select count(*) from public.sites where id = 'a0000000-0000-4000-8000-000000000101'),
  1::bigint, 'the site stays after a refused delete');

select lives_ok(
  $$ select public.delete_site('a0000000-0000-4000-8000-000000000101', 'Tenant A Main') $$,
  'the owner deletes the site');

reset role;
select is(
  (select count(*) from public.sites where id = 'a0000000-0000-4000-8000-000000000101'),
  0::bigint, 'the site is gone');
select is(
  (select count(*) from public.agents where site_id = 'a0000000-0000-4000-8000-000000000101')
  + (select count(*) from public.conversations where site_id = 'a0000000-0000-4000-8000-000000000101')
  + (select count(*) from public.visitor_identities where site_id = 'a0000000-0000-4000-8000-000000000101'),
  0::bigint, 'its agent, conversations and visitors are gone');
select is(
  (select count(*) from public.sites where id = 'b0000000-0000-4000-8000-000000000101'),
  1::bigint, 'the other tenant''s site is untouched');
select is(
  (select count(*) from public.audit_events
   where action = 'site.deleted' and entity_id = 'a0000000-0000-4000-8000-000000000101'),
  1::bigint, 'the deletion is audited');

select * from finish();
rollback;
