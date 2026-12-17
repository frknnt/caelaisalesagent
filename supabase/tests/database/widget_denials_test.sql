begin;
\ir _support/seed_baseline.psql
select plan(27);

-- Own rows, so the result is the same on a fresh and on an upgraded database.
delete from public.widget_denial_counts;
insert into public.site_keys (id, organization_id, site_id, public_key, environment, expires_at, revoked_at)
values
  ('a0000000-0000-4000-8000-000000000701', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'cael_pk_a0000000000000000000000000000701', 'production', null, null),
  ('a0000000-0000-4000-8000-000000000702', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'cael_pk_a0000000000000000000000000000702', 'production', null, now() - interval '1 day'),
  ('a0000000-0000-4000-8000-000000000703', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'cael_pk_a0000000000000000000000000000703', 'production', now() + interval '1 hour', null),
  ('b0000000-0000-4000-8000-000000000701', 'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101', 'cael_pk_b0000000000000000000000000000701', 'production', null, null);
-- A key must outlive its creation, so this one was made two days ago.
update public.site_keys set created_at = now() - interval '2 days', expires_at = now() - interval '1 minute'
where id = 'a0000000-0000-4000-8000-000000000703';
insert into public.domains (organization_id, site_id, hostname, environment, verified_at, verification_method)
values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'denial-a.example.test', 'production', now(), 'dns_txt');

create function pg_temp.outcome(p_key text, p_host text) returns text
language sql as $$ select outcome from public.widget_bootstrap(p_key, p_host, null) $$;
create function pg_temp.counted(p_site uuid, p_reason text) returns integer
language sql as $$
  select coalesce(sum(denials), 0)::integer from public.widget_denial_counts
  where site_id = p_site and reason = p_reason
$$;

-- Contract -------------------------------------------------------------------

select ok(
  (select relrowsecurity from pg_class where oid = 'public.widget_denial_counts'::regclass),
  'RLS is enabled on widget_denial_counts'
);
select ok(
  not has_any_column_privilege('anon', 'public.widget_denial_counts', 'select,insert,update')
  and not has_table_privilege('anon', 'public.widget_denial_counts', 'delete,truncate'),
  'anon has no grant'
);
select ok(
  has_table_privilege('authenticated', 'public.widget_denial_counts', 'select')
  and not has_any_column_privilege('authenticated', 'public.widget_denial_counts', 'insert,update')
  and not has_table_privilege('authenticated', 'public.widget_denial_counts', 'delete,truncate,references,trigger'),
  'authenticated may only read'
);
select ok(
  has_table_privilege('service_role', 'public.widget_denial_counts', 'select,delete')
  and not has_any_column_privilege('service_role', 'public.widget_denial_counts', 'insert,update')
  and not has_table_privilege('service_role', 'public.widget_denial_counts', 'truncate'),
  'service_role may read and reset counts, never write them'
);
select is_empty(
  $$
    select api.role_name
    from (values ('anon'), ('authenticated'), ('service_role')) as api (role_name)
    where has_function_privilege(api.role_name, 'private.record_widget_denial(text, text)', 'execute')
  $$,
  'no API role can record a denial'
);
select is_empty(
  $$
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = 'widget_denial_counts'
      and column_name ~ '(host|key|ip|address|agent|email|phone|name|hash|origin)'
  $$,
  'no host, key, address or visitor column'
);
select has_index('public', 'widget_denial_counts', 'widget_denial_counts_organization_idx', 'tenant reads are indexed');

-- Recording ------------------------------------------------------------------

set local role service_role;
select is(pg_temp.outcome('cael_pk_a0000000000000000000000000000702', 'denial-a.example.test'), 'denied', 'a revoked key is denied');
select is(pg_temp.outcome('cael_pk_a0000000000000000000000000000702', 'denial-a.example.test'), 'denied', 'and denied again');
select is(pg_temp.outcome('cael_pk_a0000000000000000000000000000703', 'denial-a.example.test'), 'denied', 'an expired key is denied');
select is(pg_temp.outcome('cael_pk_a0000000000000000000000000000701', 'evil.example.test'), 'denied', 'a foreign host is denied');
select is(pg_temp.outcome('cael_pk_b0000000000000000000000000000701', 'denial-a.example.test'), 'denied', 'a key copied to another customer is denied');
select is(pg_temp.outcome('cael_pk_00000000000000000000000000000000', 'denial-a.example.test'), 'denied', 'an unknown key is denied');
select is(pg_temp.outcome('cael_pk_a0000000000000000000000000000701', 'denial-a.example.test'), 'allowed', 'the live key on its verified host opens');
select results_eq(
  $$select outcome, retry_after, organization_id, site_id, site_key_id, site_name from public.widget_bootstrap('cael_pk_a0000000000000000000000000000702', 'denial-a.example.test', null)$$,
  $$values ('denied'::text, 0, null::uuid, null::uuid, null::uuid, null::text)$$,
  'the caller still learns nothing about the reason'
);
reset role;

select is(pg_temp.counted('a0000000-0000-4000-8000-000000000101', 'revoked_key'), 3, 'revoked key refusals are counted in one bucket');
select is(
  (select count(*)::integer from public.widget_denial_counts where reason = 'revoked_key'),
  1, 'repeats share one hourly row'
);
select is(pg_temp.counted('a0000000-0000-4000-8000-000000000101', 'expired_key'), 1, 'expiry is its own reason');
select is(pg_temp.counted('a0000000-0000-4000-8000-000000000101', 'domain_not_allowed'), 1, 'a foreign host is its own reason');
select is(pg_temp.counted('b0000000-0000-4000-8000-000000000101', 'domain_not_allowed'), 1, 'a copied key is counted for its own site');
select is(
  (select coalesce(sum(denials), 0)::integer from public.widget_denial_counts),
  6, 'unknown keys and allowed opens add nothing'
);

update public.sites set is_active = false where id = 'a0000000-0000-4000-8000-000000000101';
insert into public.widget_denial_counts (organization_id, site_id, reason, bucket, denials)
values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'revoked_key', date_trunc('hour', now()) - interval '8 days', 5);
set local role service_role;
select is(pg_temp.outcome('cael_pk_a0000000000000000000000000000701', 'denial-a.example.test'), 'denied', 'a closed site is denied');
reset role;
select is(pg_temp.counted('a0000000-0000-4000-8000-000000000101', 'site_inactive'), 1, 'a closed site is its own reason');
select is(pg_temp.counted('a0000000-0000-4000-8000-000000000101', 'revoked_key'), 3, 'counts older than a week are removed');
update public.sites set is_active = true where id = 'a0000000-0000-4000-8000-000000000101';

-- Who reads ------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000004"}';
select is(
  (select array_agg(distinct site_id) from public.widget_denial_counts),
  array['a0000000-0000-4000-8000-000000000101'::uuid],
  'a member reads only the counts of the own tenant'
);
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001"}';
select is(
  (select count(*)::integer from public.widget_denial_counts where organization_id = 'a0000000-0000-4000-8000-000000000001'),
  0, 'another tenant reads none of them'
);
select throws_ok(
  $$insert into public.widget_denial_counts (organization_id, site_id, reason, bucket) values ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000101', 'revoked_key', date_trunc('hour', now()))$$,
  '42501', null, 'a member cannot write a count'
);

select * from finish();
rollback;
