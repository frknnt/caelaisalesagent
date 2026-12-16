-- Keep existing subscriptions, prices and entitlements intact.
update public.billing_plans
set visibility = 'hidden', recommended = false
where id ~ '^(e2e_|race_)' and (visibility = 'public' or recommended);

alter table public.billing_plans
  add constraint billing_plans_test_visibility
  check (visibility = 'hidden' or id !~ '^(e2e_|race_)') not valid;
alter table public.billing_plans validate constraint billing_plans_test_visibility;
