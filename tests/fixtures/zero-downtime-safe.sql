set lock_timeout = '2s';
set statement_timeout = '30s';
create index concurrently if not exists idx_audit_events_created_at
  on public.audit_events (created_at);
