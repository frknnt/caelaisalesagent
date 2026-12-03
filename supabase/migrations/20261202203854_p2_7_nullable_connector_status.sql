-- Make absence of an HTTP response explicit in the RPC contract so generated
-- clients may omit it for timeouts, DNS failures and mapping failures.
create or replace function public.fail_connector_job(
  p_job_id uuid,
  p_error_code text,
  p_retryable boolean,
  p_response_status integer default null,
  p_duration_ms integer default 0
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  job public.connector_jobs;
  next_status text;
  delay_seconds integer;
begin
  if p_error_code !~ '^[A-Z0-9_]{3,64}$' then
    raise exception 'connector_error_code_invalid' using errcode = '22023';
  end if;
  select * into job from public.connector_jobs where id = p_job_id for update;
  if job.id is null then return 'missing'; end if;
  if job.status = 'completed' then return 'completed'; end if;
  if job.status <> 'processing' then
    raise exception 'connector_job_state_invalid' using errcode = '40001';
  end if;
  next_status := case
    when p_retryable and job.attempt_count < job.max_attempts then 'retry_wait'
    else 'dead_letter'
  end;
  delay_seconds := least(1800, 30 * (2 ^ greatest(0, job.attempt_count - 1))::integer);
  update public.connector_jobs set
    status = next_status,
    locked_at = null,
    last_error_code = p_error_code,
    next_attempt_at = case when next_status = 'retry_wait'
      then now() + make_interval(secs => delay_seconds) else next_attempt_at end,
    updated_at = now()
  where id = job.id;
  insert into public.connector_runs(
    organization_id, job_id, attempt, outcome, response_status, error_code, duration_ms
  ) values (
    job.organization_id, job.id, job.attempt_count, next_status,
    p_response_status, p_error_code, greatest(0, least(p_duration_ms, 120000))
  ) on conflict (job_id, attempt) do nothing;
  return next_status;
end;
$$;

revoke all on function public.fail_connector_job(uuid, text, boolean, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.fail_connector_job(uuid, text, boolean, integer, integer)
  to service_role;
