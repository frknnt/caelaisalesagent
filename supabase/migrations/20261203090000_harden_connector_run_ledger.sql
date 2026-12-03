-- P2.7 connector delivery history is an append-only audit ledger.
-- Security-definer completion/failure functions own all writes; workers may only
-- inspect the resulting rows directly.
revoke all on table public.connector_runs from service_role;
grant select on table public.connector_runs to service_role;
