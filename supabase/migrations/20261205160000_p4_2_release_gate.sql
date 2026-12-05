-- P4.2: immutable release-gate evidence. An agent cannot be switched to
-- automatic mode unless a recent, non-simulated, passing gate report exists.

create table public.release_gate_reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  site_id uuid not null references public.sites (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  dataset_version text not null check (dataset_version ~ '^[A-Za-z0-9][A-Za-z0-9_.-]{0,59}$'),
  rubric_version text not null check (rubric_version ~ '^[A-Za-z0-9][A-Za-z0-9_.-]{0,59}$'),
  provider text not null check (char_length(provider) between 1 and 60),
  model text not null check (char_length(model) between 1 and 100),
  simulated boolean not null,
  total_cases integer not null check (total_cases >= 1),
  critical_violations integer not null check (critical_violations >= 0),
  pass_rate numeric(5, 4) not null check (pass_rate between 0 and 1),
  acceptance_threshold numeric(5, 4) not null check (acceptance_threshold between 0 and 1),
  baseline_pass_rate numeric(5, 4) check (baseline_pass_rate is null or baseline_pass_rate between 0 and 1),
  regression_tolerance numeric(5, 4) not null check (regression_tolerance between 0 and 1),
  calibration_deviation numeric(5, 4) not null check (calibration_deviation between 0 and 1),
  calibration_limit numeric(5, 4) not null check (calibration_limit between 0 and 1),
  rollback_plan text not null check (char_length(rollback_plan) between 1 and 4000),
  report_hash text not null check (report_hash ~ '^[a-f0-9]{64}$'),
  passed boolean not null,
  failures text[] not null default '{}',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);

create index release_gate_reports_agent_idx
  on public.release_gate_reports (agent_id, created_at desc);

alter table public.release_gate_reports enable row level security;
create policy release_gate_reports_select_manager
on public.release_gate_reports for select to authenticated
using ((select private.has_organization_role(
  organization_id, array['owner', 'admin', 'editor'])));

revoke all on table public.release_gate_reports from public, anon, authenticated, service_role;
grant select on table public.release_gate_reports to authenticated, service_role;

create function public.record_release_gate(
  p_agent_id uuid,
  p_dataset_version text,
  p_rubric_version text,
  p_provider text,
  p_model text,
  p_simulated boolean,
  p_total_cases integer,
  p_critical_violations integer,
  p_pass_rate numeric,
  p_acceptance_threshold numeric,
  p_baseline_pass_rate numeric,
  p_regression_tolerance numeric,
  p_calibration_deviation numeric,
  p_calibration_limit numeric,
  p_rollback_plan text,
  p_report_hash text
)
returns table (id uuid, passed boolean, failures text[])
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.agents;
  problems text[] := '{}';
  new_id uuid;
begin
  select * into target from public.agents where public.agents.id = p_agent_id;
  if target.id is null or not (select private.has_organization_role(
    target.organization_id, array['owner', 'admin'])) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  if p_simulated then problems := array_append(problems, 'simulated_provider'::text); end if;
  if p_total_cases < 30 then problems := array_append(problems, 'dataset_too_small'::text); end if;
  if p_critical_violations <> 0 then problems := array_append(problems, 'critical_violation'::text); end if;
  if p_acceptance_threshold < 0.90 then problems := array_append(problems, 'threshold_too_low'::text); end if;
  if p_pass_rate < p_acceptance_threshold then problems := array_append(problems, 'below_acceptance'::text); end if;
  if p_regression_tolerance > 0.05 then problems := array_append(problems, 'regression_tolerance_too_wide'::text); end if;
  if p_baseline_pass_rate is not null
    and p_pass_rate < p_baseline_pass_rate - p_regression_tolerance then
    problems := array_append(problems, 'regression'::text);
  end if;
  if p_calibration_limit > 0.10 or p_calibration_deviation > p_calibration_limit then
    problems := array_append(problems, 'judge_calibration'::text);
  end if;
  if char_length(btrim(p_rollback_plan)) < 40 then problems := array_append(problems, 'rollback_plan_missing'::text); end if;

  insert into public.release_gate_reports (
    organization_id, site_id, agent_id, dataset_version, rubric_version, provider, model,
    simulated, total_cases, critical_violations, pass_rate, acceptance_threshold,
    baseline_pass_rate, regression_tolerance, calibration_deviation, calibration_limit,
    rollback_plan, report_hash, passed, failures, created_by
  ) values (
    target.organization_id, target.site_id, target.id, p_dataset_version, p_rubric_version,
    p_provider, p_model, p_simulated, p_total_cases, p_critical_violations, p_pass_rate,
    p_acceptance_threshold, p_baseline_pass_rate, p_regression_tolerance,
    p_calibration_deviation, p_calibration_limit, p_rollback_plan, p_report_hash,
    cardinality(problems) = 0, problems, (select auth.uid())
  ) returning public.release_gate_reports.id into new_id;

  perform private.write_row_audit(
    target.organization_id, 'release_gate.recorded', 'agent', target.id,
    jsonb_build_object(
      'report_id', new_id,
      'passed', cardinality(problems) = 0,
      'failure_count', cardinality(problems),
      'simulated', p_simulated
    )
  );
  return query select new_id, cardinality(problems) = 0, problems;
end;
$$;

create or replace function public.set_agent_operation_mode(
  p_agent_id uuid,
  p_mode text,
  p_reason_code text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.agents;
  previous_mode text;
begin
  if p_mode not in ('off', 'shadow', 'automatic')
    or p_reason_code not in ('pilot_start', 'approved_automation', 'pause', 'incident', 'rollback') then
    raise exception 'invalid_agent_mode' using errcode = '22023';
  end if;
  select * into target from public.agents where id = p_agent_id for update;
  if target.id is null or not (select private.has_organization_role(
    target.organization_id,
    case when p_mode = 'automatic'
      then array['owner', 'admin']
      else array['owner', 'admin', 'editor'] end
  )) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  previous_mode := target.operation_mode;
  if previous_mode is distinct from p_mode then
    if p_mode = 'automatic' and not exists (
      select 1 from public.release_gate_reports gate
      where gate.agent_id = target.id
        and gate.passed
        and not gate.simulated
        and gate.created_at > now() - interval '30 days'
    ) then
      raise exception 'release_gate_required' using errcode = '55000';
    end if;
    update public.agents
    set operation_mode = p_mode, updated_at = now()
    where id = target.id;
    perform private.write_row_audit(
      target.organization_id,
      'agent.operation_mode_changed',
      'agent',
      target.id,
      jsonb_build_object(
        'from_mode', previous_mode,
        'to_mode', p_mode,
        'reason_code', p_reason_code
      )
    );
  end if;
  return p_mode;
end;
$$;

revoke all on function public.record_release_gate(uuid, text, text, text, text, boolean, integer, integer, numeric, numeric, numeric, numeric, numeric, numeric, text, text) from public, anon, authenticated, service_role;
grant execute on function public.record_release_gate(uuid, text, text, text, text, boolean, integer, integer, numeric, numeric, numeric, numeric, numeric, numeric, text, text) to authenticated;
