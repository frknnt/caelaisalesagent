begin;
\ir _support/seed_baseline.psql
select plan(14);

select ok(
  has_function_privilege('authenticated',
    'public.save_widget_appearance(uuid,text,text,text,text[],text,smallint,smallint)', 'execute')
  and not has_function_privilege('anon',
    'public.save_widget_appearance(uuid,text,text,text,text[],text,smallint,smallint)', 'execute'),
  'only signed-in members can call the appearance function'
);
set local role authenticated;

-- Viewer: a direct update reaches no row.
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000002"}';
update public.sites set widget_subtitle = 'viewer' where id = 'a0000000-0000-4000-8000-000000000101';
select is(
  (select count(*) from public.sites where widget_subtitle = 'viewer'),
  0::bigint,
  'a viewer cannot write the appearance columns directly'
);

-- Editor of tenant A (allow).
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000004"}';
select lives_ok(
  $$ select public.save_widget_appearance('a0000000-0000-4000-8000-000000000101',
       '#1d4ed8', 'bottom-left', '  Genelde birkaç saniyede yanıtlar ',
       array['Kargo ne zaman gelir?', '', 'İade nasıl yapılır?'], 'Sorunuz mu var?',
       24::smallint, 40::smallint) $$,
  'an editor saves the widget appearance'
);
select is(
  (select concat_ws('|', widget_accent_color, widget_position, widget_subtitle,
     array_to_string(widget_starters, ';'), widget_launcher_label, widget_offset_x,
     widget_offset_y)
   from public.sites where id = 'a0000000-0000-4000-8000-000000000101'),
  '#1d4ed8|bottom-left|Genelde birkaç saniyede yanıtlar|Kargo ne zaman gelir?;İade nasıl yapılır?|Sorunuz mu var?|24|40',
  'text is trimmed and empty starters are dropped'
);
select lives_ok(
  $$ select public.save_widget_appearance('a0000000-0000-4000-8000-000000000101',
       '#1d4ed8', 'bottom-right', ' ', '{}', '', 0::smallint, 0::smallint) $$,
  'blank texts clear the subtitle and the launcher label'
);
select is(
  (select (widget_subtitle is null and widget_launcher_label is null
     and cardinality(widget_starters) = 0)::text
   from public.sites where id = 'a0000000-0000-4000-8000-000000000101'),
  'true',
  'cleared fields are stored as empty'
);
select throws_ok(
  $$ select public.save_widget_appearance('a0000000-0000-4000-8000-000000000101',
       '#1d4ed8', 'bottom-right', null, array['a','b','c','d'], null,
       0::smallint, 0::smallint) $$,
  '22023', 'widget_appearance_invalid',
  'more than three starters are refused'
);
select throws_ok(
  $$ select public.save_widget_appearance('a0000000-0000-4000-8000-000000000101',
       '#1d4ed8', 'bottom-right', null, '{}', null,
       500::smallint, 0::smallint) $$,
  '22023', 'widget_appearance_invalid',
  'an offset beyond 240px is refused'
);
select throws_ok(
  $$ select public.save_widget_appearance('a0000000-0000-4000-8000-000000000101',
       '#1d4ed8', 'bottom-right', null, '{}', repeat('a', 41),
       0::smallint, 0::smallint) $$,
  '22023', 'widget_appearance_invalid',
  'a launcher label over 40 characters is refused'
);
select throws_ok(
  $$ select public.save_widget_appearance('a0000000-0000-4000-8000-000000000101',
       'red', 'bottom-right', null, '{}', null,
       0::smallint, 0::smallint) $$,
  '22023', 'widget_appearance_invalid',
  'a color that is not a hex code is refused'
);
select throws_ok(
  $$ update public.sites set widget_offset_x = 999
     where id = 'a0000000-0000-4000-8000-000000000101' $$,
  '23514', null,
  'the column checks hold on a direct update too'
);

-- Sales and viewer (deny).
set local request.jwt.claims = '{"sub":"a5555555-5555-4555-8555-555555555555","session_id":"a5555555-0000-4000-8000-000000000005"}';
select throws_ok(
  $$ select public.save_widget_appearance('a0000000-0000-4000-8000-000000000101',
       '#1d4ed8', 'bottom-right', null, '{}', null,
       0::smallint, 0::smallint) $$,
  '42501', 'permission_denied',
  'a sales member cannot change the widget'
);
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000002"}';
select throws_ok(
  $$ select public.save_widget_appearance('a0000000-0000-4000-8000-000000000101',
       '#1d4ed8', 'bottom-right', null, '{}', null,
       0::smallint, 0::smallint) $$,
  '42501', 'permission_denied',
  'a viewer cannot change the widget'
);

-- Other tenant (deny).
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001"}';
select throws_ok(
  $$ select public.save_widget_appearance('a0000000-0000-4000-8000-000000000101',
       '#1d4ed8', 'bottom-right', null, '{}', null,
       0::smallint, 0::smallint) $$,
  '42501', 'permission_denied',
  'tenant B cannot change tenant A widget'
);

select * from finish();
rollback;
