#!/usr/bin/env bash
# F08 race proof: 20 parallel database sessions charge 20 replies against a
# 15-credit plan. Local stack only (docker container of the local Supabase DB).
# Leaves a "credit-race-*" fixture tenant behind: the usage ledger is
# append-only, like the P3.3 quota race fixture.
set -euo pipefail
db="${1:-supabase_db_caelaisalesagent}"
psql() { docker exec -i "$db" psql -U postgres -v ON_ERROR_STOP=1 -qtA "$@"; }

suffix="$(date +%s)$RANDOM"
org="$(psql -c "select gen_random_uuid()")"
psql <<SQL
insert into public.billing_plans (id, name) values ('credit_race_$suffix', 'Credit race');
insert into public.plan_entitlements (plan_id, metric, soft_limit, hard_limit, grace_amount)
select 'credit_race_$suffix', m, null, null, 0
from unnest(array['agent','site','message','ingestion','storage','seat','connector','llm_cost_micros']) m;
update public.plan_entitlements set hard_limit = 15
where plan_id = 'credit_race_$suffix' and metric = 'credits';
update public.billing_plans set active = false where id = 'credit_race_$suffix';
insert into public.organizations (id, name, public_name, slug)
values ('$org', 'Credit Race Internal', 'Credit Race', 'credit-race-$suffix');
update public.billing_subscriptions set plan_id = 'credit_race_$suffix', status = 'active'
where organization_id = '$org';
do \$\$
declare site uuid; visitor uuid; conversation uuid; asked uuid;
begin
  insert into public.sites (organization_id, name, public_name, widget_title)
  values ('$org', 'Race', 'Race', 'Race') returning id into site;
  insert into public.visitor_identities (organization_id, site_id, secret_hash)
  values ('$org', site, repeat('r', 43)) returning id into visitor;
  insert into public.conversations (organization_id, site_id, visitor_id)
  values ('$org', site, visitor) returning id into conversation;
  for i in 1..21 loop
    insert into public.messages (organization_id, conversation_id, role, sender_type, client_message_id, body)
    values ('$org', conversation, 'visitor', 'visitor', gen_random_uuid(), 'Soru') returning id into asked;
    insert into public.messages (organization_id, conversation_id, role, sender_type, reply_to, status, attempts, claimed_at)
    values ('$org', conversation, 'assistant', 'bot', asked, 'pending', 1, now());
  end loop;
end \$\$;
SQL

mapfile -t replies < <(psql -c "select id from public.messages where organization_id = '$org' and role = 'assistant'")
[[ ${#replies[@]} == 21 ]]
outcomes="$(
  for reply in "${replies[@]:0:20}"; do
    psql -c "set role service_role; select outcome from public.consume_reply_credits('$reply', 'claude-haiku-5-5')" &
  done
  wait
)"
echo "$outcomes" | sort | uniq -c
[[ $(grep -cx consumed <<<"$outcomes") == 15 ]]
[[ $(grep -cx rejected <<<"$outcomes") == 5 ]]
ledger() {
  psql -c "select count(*) || '/' || coalesce(sum(quantity),0) from public.usage_ledger where organization_id = '$org' and metric = 'credits'"
}
[[ $(ledger) == 15/15 ]]

# Exactly ten credits left. Hold the first charge open so the retry is
# already in progress when the first transaction commits.
psql -c "update public.plan_entitlements set hard_limit=25 where plan_id='credit_race_$suffix' and metric='credits'"
charge="set role service_role; select outcome from public.consume_reply_credits('${replies[20]}','claude-sonnet-5-5')"
(
  first=$(psql -c "set application_name='f08_$suffix'; begin; $charge; select pg_sleep(4); commit;")
  [[ $first == consumed ]]
) &
first_pid=$!
ready=f
for ((i=0;i<30;i++)); do
  ready=$(psql -c "select exists(select from pg_stat_activity where application_name='f08_$suffix' and wait_event='PgSleep')")
  [[ $ready == t ]] && break
  sleep 0.05
done
[[ $ready == t ]] || { echo "first session did not reach the barrier"; exit 1; }
retry=$(psql -c "$charge")
wait "$first_pid"
echo "Sonnet retry: $retry; ledger rows/credits: $(ledger)"
[[ $retry == duplicate && $(ledger) == 16/25 ]]
