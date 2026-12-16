-- Stock metering counts a row only once it really exists.
--
-- The stock meters (agent, site, seat, connector, storage) ran as BEFORE
-- INSERT triggers. A BEFORE INSERT trigger also fires for a row that
-- `insert ... on conflict do nothing` then skips, and for one that
-- `on conflict do update` turns into an update. Every save_agent_draft call
-- ("insert into public.agents ... on conflict (organization_id, site_id) do
-- nothing") therefore billed one more agent, and each accept of an existing
-- membership one more seat, while nothing was ever released for them.
--
-- AFTER INSERT row triggers fire only for rows that were inserted, so moving
-- the stock meters there removes the phantom charges. A quota error raised in
-- an AFTER trigger still aborts the statement, so the limit holds as before.
-- The flow meters (message, ingestion) stay BEFORE INSERT: they key their
-- usage on the source row and are idempotent already.

drop trigger bill_agent on public.agents;
drop trigger bill_site on public.sites;
drop trigger bill_seat on public.memberships;
drop trigger bill_connector on public.connector_configs;
drop trigger bill_storage on public.documents;

create trigger bill_agent after insert on public.agents
  for each row execute function private.bill_costly_row('agent', 'agent');
create trigger bill_site after insert on public.sites
  for each row execute function private.bill_costly_row('site', 'site');
create trigger bill_seat after insert on public.memberships
  for each row execute function private.bill_costly_row('seat', 'seat');
create trigger bill_connector after insert on public.connector_configs
  for each row execute function private.bill_costly_row('connector', 'connector');
create trigger bill_storage after insert on public.documents
  for each row execute function private.bill_costly_row('storage', 'storage');

-- One-time correction: the ledger is append-only, so each running total that
-- drifted from its real rows gets one adjustment entry bringing it back.
insert into public.usage_ledger (
  organization_id, metric, quantity, idempotency_key, source, source_id,
  period_start, period_end
)
with actual as (
  select organization_id, 'agent'::text as metric, count(*)::bigint as total
  from public.agents group by organization_id
  union all
  select organization_id, 'site', count(*)::bigint from public.sites group by organization_id
  union all
  select organization_id, 'seat', count(*)::bigint from public.memberships group by organization_id
  union all
  select organization_id, 'connector', count(*)::bigint
  from public.connector_configs group by organization_id
  union all
  select organization_id, 'storage', coalesce(sum(byte_size), 0)::bigint
  from public.documents group by organization_id
),
recorded as (
  select organization_id, metric, sum(quantity)::bigint as total
  from public.usage_ledger
  where metric in ('agent', 'site', 'seat', 'connector', 'storage')
  group by organization_id, metric
),
drift as (
  select coalesce(a.organization_id, r.organization_id) as organization_id,
    coalesce(a.metric, r.metric) as metric,
    coalesce(a.total, 0) - coalesce(r.total, 0) as delta
  from actual a
  full join recorded r using (organization_id, metric)
)
select d.organization_id, d.metric, d.delta,
  'adjustment:stock-reconcile-20261215:' || d.metric,
  'adjustment', 'stock-reconcile-20261215',
  s.current_period_start, s.current_period_end
from drift d
join public.billing_subscriptions s on s.organization_id = d.organization_id
where d.delta <> 0;
