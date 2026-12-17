begin;
\ir _support/seed_baseline.psql
select plan(25);

select ok(
  not has_table_privilege('anon', 'public.assistant_setups', 'select')
  and has_table_privilege('authenticated', 'public.assistant_setups', 'select')
  and not has_table_privilege('authenticated', 'public.assistant_setups', 'insert,update,delete'),
  'members read setups; nobody writes them directly'
);
select ok(
  has_function_privilege('authenticated', 'public.start_assistant_setup(uuid,text,text,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.start_assistant_setup(uuid,text,text,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.save_assistant_setup(uuid,text[],text,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.mark_assistant_installed(uuid)', 'execute'),
  'anonymous callers cannot run the wizard functions'
);
select ok(
  not has_function_privilege('authenticated', 'public.mark_assistant_installed(uuid)', 'execute'),
  'nobody declares an assistant installed by hand (20261215162000)'
);

set local role authenticated;

-- Owner of tenant A (allow): site, setup, preview domain and key together.
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select set_config('test.site_a', public.start_assistant_setup(
  'a0000000-0000-4000-8000-000000000001', 'Mağaza A', 'ecommerce', 'shopify',
  'https://wizard-a.example.test/'
)::text, true);
select is(
  (select line || ':' || platform || ':' || status from public.assistant_setups
   where site_id = current_setting('test.site_a')::uuid),
  'ecommerce:shopify:draft',
  'the owner starts an e-commerce setup with its store platform'
);
select is(
  (select hostname || ':' || environment || ':' || (verified_at is null)::text
   from public.domains where site_id = current_setting('test.site_a')::uuid),
  'wizard-a.example.test:preview:true',
  'the website becomes an unverified preview domain'
);
select is(
  (select count(*) from public.site_keys
   where site_id = current_setting('test.site_a')::uuid and environment = 'preview'
     and expires_at <= now() + interval '30 days'),
  1::bigint,
  'one preview key valid for at most 30 days'
);
select throws_ok(
  $$ select public.start_assistant_setup('a0000000-0000-4000-8000-000000000001',
       'Otel', 'hospitality', 'shopify', null) $$,
  '22023', 'assistant_setup_invalid',
  'a store platform does not fit a hospitality setup'
);
select throws_ok(
  $$ select public.start_assistant_setup('a0000000-0000-4000-8000-000000000001',
       'Site', 'universal', null, 'http://insecure.example.test') $$,
  '22023', 'assistant_setup_invalid',
  'only https websites are accepted'
);
select lives_ok(
  format($$ select public.save_assistant_setup(%L, array['Kargo ne zaman gelir?', ' ', 'İade nasıl yapılır?'],
    'Online mağaza', '#2563eb', 'bottom-left') $$, current_setting('test.site_a')),
  'the owner saves starters, role and look'
);
select is(
  (select array_to_string(conversation_starters, '|') || ':' || role_description
   from public.assistant_setups where site_id = current_setting('test.site_a')::uuid),
  'Kargo ne zaman gelir?|İade nasıl yapılır?:Online mağaza',
  'empty starters are dropped'
);
select is(
  (select widget_accent_color || ':' || widget_position from public.sites
   where id = current_setting('test.site_a')::uuid),
  '#2563eb:bottom-left',
  'the look reaches the widget settings of the site'
);
select is(
  (select array_to_string(widget_starters, '|') from public.sites
   where id = current_setting('test.site_a')::uuid),
  'Kargo ne zaman gelir?|İade nasıl yapılır?',
  'the starters reach the live widget of the site'
);
select public.save_widget_appearance(current_setting('test.site_a')::uuid,
  '#2563eb', 'bottom-left', null, array['Stokta var mı?'], null, 0::smallint, 0::smallint);
select is(
  (select array_to_string(conversation_starters, '|') from public.assistant_setups
   where site_id = current_setting('test.site_a')::uuid),
  'Stokta var mı?',
  'starters saved on the appearance page reach the wizard too'
);
select throws_ok(
  format($$ select public.save_assistant_setup(%L, array['a','b','c','d'], null, '#2563eb', 'bottom-right') $$,
    current_setting('test.site_a')),
  '22023', 'assistant_setup_invalid',
  'more than three starters are refused'
);
select throws_ok(
  format($$ select public.save_assistant_setup(%L, '{}', null, 'blue', 'bottom-right') $$,
    current_setting('test.site_a')),
  '22023', 'assistant_setup_invalid',
  'a color that is not a hex code is refused'
);
select throws_ok(
  format($$ update public.assistant_setups set status = 'installed' where site_id = %L $$,
    current_setting('test.site_a')),
  '42501', null,
  'a direct update is refused'
);

-- Editor (allow to save, deny to start and to mark installed).
set local request.jwt.claims = '{"sub":"a4444444-4444-4444-8444-444444444444","session_id":"a4444444-0000-4000-8000-000000000004"}';
select lives_ok(
  format($$ select public.save_assistant_setup(%L, '{}', null, '#0b0c0f', 'bottom-right') $$,
    current_setting('test.site_a')),
  'an editor saves personality and look'
);
select throws_ok(
  $$ select public.start_assistant_setup('a0000000-0000-4000-8000-000000000001', 'Site', 'universal') $$,
  '42501', 'permission_denied',
  'an editor cannot create a site'
);

-- Viewer (deny).
set local request.jwt.claims = '{"sub":"a2222222-2222-4222-8222-222222222222","session_id":"a2222222-0000-4000-8000-000000000002"}';
select throws_ok(
  format($$ select public.save_assistant_setup(%L, '{}', null, '#0b0c0f', 'bottom-right') $$,
    current_setting('test.site_a')),
  '42501', 'permission_denied',
  'a viewer cannot change the setup'
);

-- Other tenant (deny, and sees nothing).
set local request.jwt.claims = '{"sub":"b1111111-1111-4111-8111-111111111111","session_id":"b1111111-0000-4000-8000-000000000001"}';
select throws_ok(
  format($$ select public.mark_assistant_installed(%L) $$, current_setting('test.site_a')),
  '42501', 'permission denied for function mark_assistant_installed',
  'tenant B cannot mark tenant A installed'
);
select is(
  (select count(*) from public.assistant_setups where site_id = current_setting('test.site_a')::uuid),
  0::bigint,
  'tenant B does not see tenant A setups'
);

-- Back to the owner: declaring it installed is refused; loading it is not.
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","session_id":"a1111111-0000-4000-8000-000000000001"}';
select throws_ok(
  format($$ select public.mark_assistant_installed(%L) $$, current_setting('test.site_a')),
  '42501', 'permission denied for function mark_assistant_installed',
  'the owner cannot declare the assistant installed'
);
select is(
  (select status from public.assistant_setups
   where site_id = current_setting('test.site_a')::uuid),
  'draft', 'the setup waits for the widget to load');

reset role;
insert into public.widget_sessions (organization_id, site_id, site_key_id, bootstrap_id, origin, expires_at)
select k.organization_id, k.site_id, k.id, gen_random_uuid(), 'https://wizard-a.example.test',
  now() + interval '10 minutes'
from public.site_keys k where k.site_id = current_setting('test.site_a')::uuid limit 1;
select is(
  (select status || ':' || (installed_at is not null)::text from public.assistant_setups
   where site_id = current_setting('test.site_a')::uuid),
  'installed:true',
  'the first widget load marks the assistant installed'
);
create temporary table first_install as
select installed_at from public.assistant_setups where site_id = current_setting('test.site_a')::uuid;
insert into public.widget_sessions (organization_id, site_id, site_key_id, bootstrap_id, origin, expires_at)
select k.organization_id, k.site_id, k.id, gen_random_uuid(), 'https://wizard-a.example.test',
  now() + interval '10 minutes'
from public.site_keys k where k.site_id = current_setting('test.site_a')::uuid limit 1;
select is(
  (select installed_at from public.assistant_setups where site_id = current_setting('test.site_a')::uuid),
  (select installed_at from first_install),
  'later widget loads keep the first install time');

select * from finish();
rollback;
