begin;
\ir _support/seed_baseline.psql
select plan(6);

select lives_ok($$insert into public.billing_plans(id,name,visibility)
  values ('e2e_f05','Private','hidden'), ('race_f05','Private','hidden')$$,
  'test plans can still be created privately');
select throws_ok($$insert into public.billing_plans(id,name,visibility)
  values ('e2e_f05_new','Test','public')$$,'23514',null,'cannot create a public e2e plan');
select throws_ok($$update public.billing_plans set visibility = 'public'
  where id = 'race_f05'$$,'23514',null,'cannot publish a race plan');
select throws_ok($$update public.billing_plans set visibility = 'public'
  where id = 'e2e_f05'$$,'23514',null,'cannot publish an e2e plan');
select lives_ok($$insert into public.billing_plans(id,name,visibility)
  values ('racer_f05','Normal','public'), ('team_e2e_f05','Normal','public')$$,
  'only exact prefixes are reserved');
select ok(not exists (select 1 from jsonb_array_elements(public.public_plan_catalog()->'plans') p
  where p->>'id' ~ '^(e2e_|race_)'), 'published catalog excludes test plans');

select * from finish();
rollback;
