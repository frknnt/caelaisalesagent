begin;
\ir _support/seed_baseline.psql
select plan(24);

delete from public.widget_denial_counts;

-- Schema, RLS and grants ----------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.site_security_filters'::regclass),
  'RLS is enabled on site_security_filters');
select ok(
  not has_any_column_privilege('anon', 'public.site_security_filters', 'select,insert,update')
  and not has_table_privilege('anon', 'public.site_security_filters', 'delete,truncate'),
  'anonymous visitors cannot read or write filters');
select ok(
  has_table_privilege('authenticated', 'public.site_security_filters', 'select,insert,update')
  and not has_table_privilege('authenticated', 'public.site_security_filters', 'delete,truncate'),
  'members read and save; nobody deletes through the API');
select ok(
  has_table_privilege('service_role', 'public.site_security_filters', 'select')
  and not has_any_column_privilege('service_role', 'public.site_security_filters', 'insert,update'),
  'the widget server only reads filters');
select ok(
  has_function_privilege('service_role', 'public.record_widget_filter_hit(uuid,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.record_widget_filter_hit(uuid,text)', 'execute')
  and not has_function_privilege('anon', 'public.record_widget_filter_hit(uuid,text)', 'execute'),
  'only the server counts filter hits');

-- Owner A saves filters for its site ----------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001","aal":"aal1"}';
select lives_ok(
  $$ insert into public.site_security_filters
       (site_id, organization_id, blocked_ips, blocked_countries, spam_filter_enabled, blocked_topics)
     values ('a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000000001',
       '{203.0.113.7,198.51.100.0/24}', '{RU}', true, '{bahis}') $$,
  'allow: owner A saves filters for its own site');
select is((select blocked_ips::text from public.site_security_filters
  where site_id = 'a0000000-0000-4000-8000-000000000101'),
  '{203.0.113.7,198.51.100.0/24}', 'single addresses and CIDR networks are stored as inet');
select throws_ok(
  $$ update public.site_security_filters set blocked_countries = '{tr}'
     where site_id = 'a0000000-0000-4000-8000-000000000101' $$,
  '23514', null, 'deny: a lower-case or malformed country code');
select throws_ok(
  $$ update public.site_security_filters set blocked_ips = '{not-an-ip}'
     where site_id = 'a0000000-0000-4000-8000-000000000101' $$,
  '22P02', null, 'deny: an unreadable address');
select throws_ok(
  $$ update public.site_security_filters set blocked_topics = '{x}'
     where site_id = 'a0000000-0000-4000-8000-000000000101' $$,
  '23514', null, 'deny: a one-letter topic');
select throws_ok(
  $$ update public.site_security_filters set spam_max_chars = 5000
     where site_id = 'a0000000-0000-4000-8000-000000000101' $$,
  '23514', null, 'deny: a length limit above the widget maximum');
select throws_ok(
  $$ insert into public.site_security_filters (site_id, organization_id)
     values ('b0000000-0000-4000-8000-000000000101', 'b0000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'deny: owner A cannot write tenant B filters');
select throws_ok(
  $$ insert into public.site_security_filters (site_id, organization_id)
     values ('b0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000000001') $$,
  '23503', null, 'deny: a tenant B site cannot be filed under tenant A');

-- Editor writes, viewer only reads ------------------------------------------------
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000004","aal":"aal1"}';
select lives_ok(
  $$ update public.site_security_filters set spam_max_links = 3
     where site_id = 'a0000000-0000-4000-8000-000000000101' $$,
  'allow: editor A changes the filters');
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000002","aal":"aal1"}';
select is((select spam_max_links::int from public.site_security_filters
  where site_id = 'a0000000-0000-4000-8000-000000000101'), 3, 'allow: viewer A reads the filters');
update public.site_security_filters set spam_max_links = 9
where site_id = 'a0000000-0000-4000-8000-000000000101';
reset role;
select is((select spam_max_links::int from public.site_security_filters
  where site_id = 'a0000000-0000-4000-8000-000000000101'), 3, 'deny: viewer A cannot change them');

-- Tenant B sees nothing of tenant A ------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001","aal":"aal1"}';
select is_empty($$ select site_id from public.site_security_filters $$,
  'deny: owner B reads no tenant A filters');
update public.site_security_filters set blocked_ips = '{}'
where site_id = 'a0000000-0000-4000-8000-000000000101';
select throws_ok(
  $$ select public.record_widget_filter_hit('a0000000-0000-4000-8000-000000000101', 'spam') $$,
  '42501', null, 'deny: a member cannot inflate the counter');
reset role;
select is((select cardinality(blocked_ips) from public.site_security_filters
  where site_id = 'a0000000-0000-4000-8000-000000000101'), 2, 'deny: owner B cannot clear them');

-- Counter: reasons only, per site and hour -----------------------------------------
set local role service_role;
select lives_ok(
  $$ select public.record_widget_filter_hit('a0000000-0000-4000-8000-000000000101', 'ip_blocked');
     select public.record_widget_filter_hit('a0000000-0000-4000-8000-000000000101', 'ip_blocked');
     select public.record_widget_filter_hit('a0000000-0000-4000-8000-000000000101', 'off_topic') $$,
  'allow: the server counts filter hits');
select throws_ok(
  $$ select public.record_widget_filter_hit('a0000000-0000-4000-8000-000000000101', 'revoked_key') $$,
  '22023', 'filter_reason_invalid', 'deny: key reasons are not filter hits');
select lives_ok(
  $$ select public.record_widget_filter_hit('00000000-0000-4000-8000-0000000000ff', 'spam') $$,
  'an unknown site is ignored');
reset role;
select results_eq(
  $$ select reason, denials from public.widget_denial_counts order by reason $$,
  $$ values ('ip_blocked'::text, 2), ('off_topic'::text, 1) $$,
  'one row per reason, nothing about the visitor');

set local role authenticated;
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001","aal":"aal1"}';
select is_empty($$ select reason from public.widget_denial_counts $$,
  'deny: owner B reads no tenant A counts');
reset role;

select * from finish();
rollback;
