begin;
\ir _support/seed_baseline.psql
select plan(10);

-- Own rows, so the result is the same on a fresh and on an upgraded database.
insert into public.site_keys (id, organization_id, site_id, public_key, environment, expires_at)
values ('a0000000-0000-4000-8000-000000000801', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'cael_pk_a0000000000000000000000000000801', 'production', null);
insert into public.widget_sessions (id, organization_id, site_id, site_key_id, bootstrap_id, origin, expires_at)
values
  ('a0000000-0000-4000-8000-000000000811', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000000801', 'f0000000-0000-4000-8000-000000000811', 'https://a.example.test', now() + interval '30 minutes'),
  ('a0000000-0000-4000-8000-000000000812', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000000801', 'f0000000-0000-4000-8000-000000000812', 'https://a.example.test', now() + interval '30 minutes');

select ok(
  not has_function_privilege('anon', 'public.widget_request_human_handoff(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.widget_request_human_handoff(uuid)', 'execute'),
  'browsers and members cannot request a visitor handoff directly'
);
select ok(
  has_function_privilege('service_role', 'public.widget_request_human_handoff(uuid)', 'execute'),
  'the service role requests it after checking the widget session'
);

set local role service_role;

select throws_ok(
  $$ select public.widget_request_human_handoff('a0000000-0000-4000-8000-000000000811') $$,
  '28000', 'session_not_bound',
  'a session without a visitor is refused'
);
select lives_ok(
  $$ select * from public.widget_attach_visitor('a0000000-0000-4000-8000-000000000811', null, repeat('h', 43)) $$,
  'the visitor is attached'
);
select is(
  public.widget_request_human_handoff('a0000000-0000-4000-8000-000000000811'),
  'no_conversation',
  'nothing is handed off before the visitor writes'
);
select lives_ok(
  $$ select * from public.widget_post_message('a0000000-0000-4000-8000-000000000811', 'c0000000-0000-4000-8000-000000000801', 'Bir kisiyle gorusmek istiyorum.') $$,
  'the visitor writes'
);
select is(
  public.widget_request_human_handoff('a0000000-0000-4000-8000-000000000811'),
  'requested',
  'the open conversation goes to the team'
);
select is(
  (select handoff_state || ':' || handoff_reason || ':' || (assigned_to is null)::text || ':' || (sla_due_at > now())::text
   from public.conversations
   where visitor_id = (select visitor_id from public.visitor_sessions where widget_session_id = 'a0000000-0000-4000-8000-000000000811')),
  'human:visitor_requested:true:true',
  'the inbox sees a human handoff the visitor asked for, with an SLA'
);
select is(
  (select count(*)::integer from public.audit_events
   where action = 'conversation.handoff_requested' and metadata ->> 'source' = 'widget'
     and entity_id = (select id from public.conversations where visitor_id = (
       select visitor_id from public.visitor_sessions where widget_session_id = 'a0000000-0000-4000-8000-000000000811'))),
  1,
  'the request is audited once'
);
select is(
  public.widget_request_human_handoff('a0000000-0000-4000-8000-000000000811'),
  'already_human',
  'a second click changes nothing'
);

select * from finish();
rollback;
