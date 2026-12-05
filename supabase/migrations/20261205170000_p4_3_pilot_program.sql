-- P4.3: 10-site pilot program records. Tools only: cohort, baseline, setup time,
-- versioned pilot consent, issue taxonomy/owner, feedback interviews, lead
-- verdicts and immutable weekly review snapshots. No contact details are stored.

create table public.pilot_sites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  site_id uuid not null,
  vertical text not null check (vertical in (
    'real_estate', 'health_beauty', 'education', 'professional_services',
    'software_b2b', 'automotive', 'other'
  )),
  evidence_kind text not null check (evidence_kind in ('real_customer', 'internal_test')),
  owner_id uuid not null references public.profiles (id),
  status text not null default 'planned'
    check (status in ('planned', 'onboarding', 'live', 'paused', 'churned')),
  setup_started_at timestamptz,
  setup_completed_at timestamptz,
  baseline_period_start date,
  baseline_period_end date,
  baseline_form_views integer check (baseline_form_views >= 0),
  baseline_form_starts integer check (baseline_form_starts >= 0),
  baseline_form_completions integer check (baseline_form_completions >= 0),
  baseline_qualified_leads integer check (baseline_qualified_leads >= 0),
  created_at timestamptz not null default clock_timestamp(),
  unique (organization_id, id),
  unique (organization_id, site_id),
  foreign key (organization_id, site_id)
    references public.sites (organization_id, id) on delete cascade,
  check (setup_completed_at is null
    or (setup_started_at is not null and setup_completed_at >= setup_started_at)),
  check (baseline_period_start is null
    or (baseline_period_end > baseline_period_start
      and baseline_form_views is not null and baseline_form_starts is not null
      and baseline_form_completions is not null and baseline_qualified_leads is not null
      and baseline_form_completions <= baseline_form_starts
      and baseline_form_starts <= baseline_form_views
      and baseline_qualified_leads <= baseline_form_completions))
);

create table public.pilot_consents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  pilot_site_id uuid not null,
  purpose text not null check (purpose in ('pilot_participation', 'feedback_interview', 'case_study')),
  granted boolean not null,
  text_version text not null check (text_version ~ '^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$'),
  source text not null check (source in ('contract', 'email_confirmation', 'dashboard', 'meeting_notes')),
  recorded_by uuid not null references public.profiles (id),
  recorded_at timestamptz not null default clock_timestamp(),
  foreign key (organization_id, pilot_site_id)
    references public.pilot_sites (organization_id, id) on delete cascade
);

create table public.pilot_issues (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  pilot_site_id uuid not null,
  category text not null check (category in (
    'agent_quality', 'knowledge_gap', 'integration', 'security', 'privacy',
    'performance', 'widget_ux', 'billing', 'false_lead', 'other'
  )),
  severity text not null check (severity in ('low', 'medium', 'high', 'critical')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  title text not null check (char_length(title) between 3 and 140),
  owner_id uuid not null references public.profiles (id),
  opened_at timestamptz not null default clock_timestamp(),
  resolved_at timestamptz,
  foreign key (organization_id, pilot_site_id)
    references public.pilot_sites (organization_id, id) on delete cascade,
  check ((status = 'resolved') = (resolved_at is not null))
);

create table public.pilot_interviews (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  pilot_site_id uuid not null,
  interviewed_on date not null,
  interviewer_id uuid not null references public.profiles (id),
  paid_continuation text not null check (paid_continuation in ('yes', 'maybe', 'no', 'undecided')),
  ease_score integer not null check (ease_score between 1 and 5),
  top_blocker text check (top_blocker is null or top_blocker in (
    'agent_quality', 'knowledge_gap', 'integration', 'security', 'privacy',
    'performance', 'widget_ux', 'billing', 'false_lead', 'other'
  )),
  notes text check (notes is null or char_length(notes) <= 1500),
  recorded_at timestamptz not null default clock_timestamp(),
  foreign key (organization_id, pilot_site_id)
    references public.pilot_sites (organization_id, id) on delete cascade
);

create table public.pilot_lead_flags (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  pilot_site_id uuid not null,
  lead_id uuid not null,
  verdict text not null check (verdict in ('valid', 'false_lead', 'spam')),
  sales_feedback text not null check (sales_feedback in ('useful', 'neutral', 'not_useful', 'no_contact')),
  dossier_used boolean not null default false,
  flagged_by uuid not null references public.profiles (id),
  flagged_at timestamptz not null default clock_timestamp(),
  unique (pilot_site_id, lead_id),
  foreign key (organization_id, pilot_site_id)
    references public.pilot_sites (organization_id, id) on delete cascade
);

create table public.pilot_weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  pilot_site_id uuid not null,
  week_start date not null,
  summary text not null check (char_length(summary) between 3 and 1500),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  reviewed_by uuid not null references public.profiles (id),
  reviewed_at timestamptz not null default clock_timestamp(),
  unique (pilot_site_id, week_start),
  foreign key (organization_id, pilot_site_id)
    references public.pilot_sites (organization_id, id) on delete cascade
);

create index pilot_consents_site_idx on public.pilot_consents (pilot_site_id, purpose, recorded_at desc);
create index pilot_issues_site_idx on public.pilot_issues (pilot_site_id, status);
create index pilot_interviews_site_idx on public.pilot_interviews (pilot_site_id, interviewed_on desc);
create index pilot_lead_flags_site_idx on public.pilot_lead_flags (pilot_site_id);
create index pilot_sites_owner_idx on public.pilot_sites (owner_id);
create index pilot_consents_by_idx on public.pilot_consents (recorded_by);
create index pilot_issues_owner_idx on public.pilot_issues (owner_id);
create index pilot_interviews_by_idx on public.pilot_interviews (interviewer_id);
create index pilot_lead_flags_by_idx on public.pilot_lead_flags (flagged_by);
create index pilot_weekly_reviews_by_idx on public.pilot_weekly_reviews (reviewed_by);

-- Append-only evidence: consent and weekly snapshots and interviews never change.
create function private.pilot_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- A pilot site (or organisation) delete cascades through the FK trigger
  -- depth; direct deletes and every update are rejected.
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  raise exception 'pilot_record_immutable' using errcode = '55000';
end;
$$;
create trigger pilot_consents_immutable before update or delete on public.pilot_consents
  for each row execute function private.pilot_immutable();
create trigger pilot_interviews_immutable before update or delete on public.pilot_interviews
  for each row execute function private.pilot_immutable();
create trigger pilot_weekly_reviews_immutable before update or delete on public.pilot_weekly_reviews
  for each row execute function private.pilot_immutable();

insert into private.personal_data_inventory (table_name, category, erasure, note)
values
  ('pilot_lead_flags', 'lead', 'delete', 'Verdict on an analytics lead id; no contact details'),
  ('pilot_sites', 'evidence', 'retain_no_pii', 'Customer-site pilot metadata and baseline counts; no personal data'),
  ('pilot_consents', 'consent', 'retain_no_pii', 'Organisation-level pilot consent evidence; no personal data'),
  ('pilot_issues', 'evidence', 'retain_no_pii', 'Issue titles must not contain personal data'),
  ('pilot_interviews', 'evidence', 'retain_no_pii', 'Interview notes must not contain personal data'),
  ('pilot_weekly_reviews', 'evidence', 'retain_no_pii', 'Weekly metric snapshots; aggregate counts only');

-- RLS: managers read; every write goes through the RPCs below -----------------
alter table public.pilot_sites enable row level security;
alter table public.pilot_consents enable row level security;
alter table public.pilot_issues enable row level security;
alter table public.pilot_interviews enable row level security;
alter table public.pilot_lead_flags enable row level security;
alter table public.pilot_weekly_reviews enable row level security;

create policy pilot_sites_select on public.pilot_sites for select to authenticated
  using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor', 'sales'])));
create policy pilot_consents_select on public.pilot_consents for select to authenticated
  using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor', 'sales'])));
create policy pilot_issues_select on public.pilot_issues for select to authenticated
  using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor', 'sales'])));
create policy pilot_interviews_select on public.pilot_interviews for select to authenticated
  using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor', 'sales'])));
create policy pilot_lead_flags_select on public.pilot_lead_flags for select to authenticated
  using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor', 'sales'])));
create policy pilot_weekly_reviews_select on public.pilot_weekly_reviews for select to authenticated
  using ((select private.has_organization_role(organization_id, array['owner', 'admin', 'editor', 'sales'])));

revoke all on table public.pilot_sites, public.pilot_consents, public.pilot_issues,
  public.pilot_interviews, public.pilot_lead_flags, public.pilot_weekly_reviews
  from public, anon, authenticated, service_role;
grant select on table public.pilot_sites, public.pilot_consents, public.pilot_issues,
  public.pilot_interviews, public.pilot_lead_flags, public.pilot_weekly_reviews
  to authenticated, service_role;
grant delete on table public.pilot_sites to service_role;

-- Resolves a pilot site and enforces the caller's role (inside the function). ----
create function private.pilot_site_for(p_pilot_site_id uuid, p_roles text[])
returns public.pilot_sites
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target public.pilot_sites;
begin
  select * into target from public.pilot_sites where id = p_pilot_site_id;
  if target.id is null
    or not (select private.has_organization_role(target.organization_id, p_roles)) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  return target;
end;
$$;

create function public.register_pilot_site(
  p_site_id uuid,
  p_vertical text,
  p_evidence_kind text,
  p_owner_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_site public.sites;
  new_id uuid;
begin
  select * into target_site from public.sites where id = p_site_id;
  if target_site.id is null or not (select private.has_organization_role(
    target_site.organization_id, array['owner', 'admin']
  )) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.memberships
    where organization_id = target_site.organization_id and user_id = p_owner_id
  ) then
    raise exception 'owner_not_member' using errcode = '22023';
  end if;
  insert into public.pilot_sites (organization_id, site_id, vertical, evidence_kind, owner_id)
  values (target_site.organization_id, target_site.id, p_vertical, p_evidence_kind, p_owner_id)
  returning id into new_id;
  perform private.write_row_audit(target_site.organization_id, 'pilot.site_registered', 'pilot_site', new_id,
    jsonb_build_object('vertical', p_vertical, 'evidence_kind', p_evidence_kind));
  return new_id;
end;
$$;

create function public.set_pilot_status(p_pilot_site_id uuid, p_status text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.pilot_sites := private.pilot_site_for(p_pilot_site_id, array['owner', 'admin']);
begin
  if p_status not in ('planned', 'onboarding', 'live', 'paused', 'churned') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  update public.pilot_sites set status = p_status where id = target.id;
  perform private.write_row_audit(target.organization_id, 'pilot.status_changed', 'pilot_site', target.id,
    jsonb_build_object('from', target.status, 'to', p_status));
  return p_status;
end;
$$;

create function public.record_pilot_baseline(
  p_pilot_site_id uuid,
  p_period_start date,
  p_period_end date,
  p_views integer,
  p_starts integer,
  p_completions integer,
  p_qualified integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.pilot_sites := private.pilot_site_for(p_pilot_site_id, array['owner', 'admin', 'editor']);
begin
  update public.pilot_sites set
    baseline_period_start = p_period_start, baseline_period_end = p_period_end,
    baseline_form_views = p_views, baseline_form_starts = p_starts,
    baseline_form_completions = p_completions, baseline_qualified_leads = p_qualified
  where id = target.id;
  perform private.write_row_audit(target.organization_id, 'pilot.baseline_recorded', 'pilot_site', target.id,
    jsonb_build_object('views', p_views, 'completions', p_completions));
end;
$$;

create function public.record_pilot_setup(
  p_pilot_site_id uuid,
  p_started_at timestamptz,
  p_completed_at timestamptz
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.pilot_sites := private.pilot_site_for(p_pilot_site_id, array['owner', 'admin', 'editor']);
begin
  if p_started_at is null or (p_completed_at is not null and p_completed_at < p_started_at) then
    raise exception 'invalid_setup_window' using errcode = '22023';
  end if;
  update public.pilot_sites set setup_started_at = p_started_at, setup_completed_at = p_completed_at
  where id = target.id;
  perform private.write_row_audit(target.organization_id, 'pilot.setup_recorded', 'pilot_site', target.id,
    jsonb_build_object('completed', p_completed_at is not null));
  return case when p_completed_at is null then null
    else round(extract(epoch from (p_completed_at - p_started_at)) / 60)::integer end;
end;
$$;

create function public.record_pilot_consent(
  p_pilot_site_id uuid,
  p_purpose text,
  p_granted boolean,
  p_text_version text,
  p_source text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.pilot_sites := private.pilot_site_for(p_pilot_site_id, array['owner', 'admin']);
  new_id uuid;
begin
  insert into public.pilot_consents (organization_id, pilot_site_id, purpose, granted, text_version, source, recorded_by)
  values (target.organization_id, target.id, p_purpose, p_granted, p_text_version, p_source, auth.uid())
  returning id into new_id;
  perform private.write_row_audit(target.organization_id, 'pilot.consent_recorded', 'pilot_site', target.id,
    jsonb_build_object('purpose', p_purpose, 'granted', p_granted, 'text_version', p_text_version));
  return new_id;
end;
$$;

create function public.open_pilot_issue(
  p_pilot_site_id uuid,
  p_category text,
  p_severity text,
  p_title text,
  p_owner_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.pilot_sites := private.pilot_site_for(p_pilot_site_id, array['owner', 'admin', 'editor', 'sales']);
  new_id uuid;
begin
  if not exists (
    select 1 from public.memberships
    where organization_id = target.organization_id and user_id = p_owner_id
  ) then
    raise exception 'owner_not_member' using errcode = '22023';
  end if;
  insert into public.pilot_issues (organization_id, pilot_site_id, category, severity, title, owner_id)
  values (target.organization_id, target.id, p_category, p_severity, p_title, p_owner_id)
  returning id into new_id;
  perform private.write_row_audit(target.organization_id, 'pilot.issue_opened', 'pilot_issue', new_id,
    jsonb_build_object('category', p_category, 'severity', p_severity));
  return new_id;
end;
$$;

create function public.update_pilot_issue(p_issue_id uuid, p_status text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  issue public.pilot_issues;
  target public.pilot_sites;
begin
  select * into issue from public.pilot_issues where id = p_issue_id;
  if issue.id is null then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  target := private.pilot_site_for(issue.pilot_site_id, array['owner', 'admin', 'editor']);
  if p_status not in ('open', 'in_progress', 'resolved') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  update public.pilot_issues
  set status = p_status, resolved_at = case when p_status = 'resolved' then clock_timestamp() end
  where id = issue.id;
  perform private.write_row_audit(target.organization_id, 'pilot.issue_updated', 'pilot_issue', issue.id,
    jsonb_build_object('from', issue.status, 'to', p_status));
  return p_status;
end;
$$;

create function public.record_pilot_interview(
  p_pilot_site_id uuid,
  p_interviewed_on date,
  p_paid_continuation text,
  p_ease_score integer,
  p_top_blocker text,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.pilot_sites := private.pilot_site_for(p_pilot_site_id, array['owner', 'admin']);
  new_id uuid;
begin
  if coalesce((
    select granted from public.pilot_consents
    where pilot_site_id = target.id and purpose = 'feedback_interview'
    order by recorded_at desc, id desc limit 1
  ), false) is not true then
    raise exception 'interview_consent_required' using errcode = '55000';
  end if;
  insert into public.pilot_interviews (organization_id, pilot_site_id, interviewed_on, interviewer_id,
    paid_continuation, ease_score, top_blocker, notes)
  values (target.organization_id, target.id, p_interviewed_on, auth.uid(),
    p_paid_continuation, p_ease_score, p_top_blocker, p_notes)
  returning id into new_id;
  perform private.write_row_audit(target.organization_id, 'pilot.interview_recorded', 'pilot_site', target.id,
    jsonb_build_object('paid_continuation', p_paid_continuation));
  return new_id;
end;
$$;

create function public.flag_pilot_lead(
  p_pilot_site_id uuid,
  p_lead_id uuid,
  p_verdict text,
  p_sales_feedback text,
  p_dossier_used boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.pilot_sites := private.pilot_site_for(p_pilot_site_id, array['owner', 'admin', 'sales']);
  flag_id uuid;
begin
  if not exists (
    select 1 from public.analytics_events
    where organization_id = target.organization_id and site_id = target.site_id
      and event_type = 'lead' and coalesce(lead_id, session_id) = p_lead_id
  ) then
    raise exception 'unknown_lead' using errcode = '22023';
  end if;
  insert into public.pilot_lead_flags (organization_id, pilot_site_id, lead_id, verdict, sales_feedback, dossier_used, flagged_by)
  values (target.organization_id, target.id, p_lead_id, p_verdict, p_sales_feedback, p_dossier_used, auth.uid())
  on conflict (pilot_site_id, lead_id) do update set
    verdict = excluded.verdict, sales_feedback = excluded.sales_feedback,
    dossier_used = excluded.dossier_used, flagged_by = excluded.flagged_by,
    flagged_at = clock_timestamp()
  returning id into flag_id;
  perform private.write_row_audit(target.organization_id, 'pilot.lead_flagged', 'pilot_lead_flag', flag_id,
    jsonb_build_object('verdict', p_verdict, 'sales_feedback', p_sales_feedback));
  return flag_id;
end;
$$;

create function public.record_pilot_weekly_review(
  p_pilot_site_id uuid,
  p_week_start date,
  p_summary text,
  p_snapshot jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.pilot_sites := private.pilot_site_for(p_pilot_site_id, array['owner', 'admin', 'editor']);
  new_id uuid;
begin
  insert into public.pilot_weekly_reviews (organization_id, pilot_site_id, week_start, summary, snapshot, reviewed_by)
  values (target.organization_id, target.id, p_week_start, p_summary, p_snapshot, auth.uid())
  returning id into new_id;
  perform private.write_row_audit(target.organization_id, 'pilot.weekly_review_recorded', 'pilot_site', target.id,
    jsonb_build_object('week_start', p_week_start));
  return new_id;
end;
$$;

revoke all on function private.pilot_immutable() from public;
revoke all on function private.pilot_site_for(uuid, text[]) from public;
grant execute on function private.pilot_site_for(uuid, text[]) to authenticated;

revoke all on function public.register_pilot_site(uuid, text, text, uuid) from public, anon, authenticated, service_role;
revoke all on function public.set_pilot_status(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.record_pilot_baseline(uuid, date, date, integer, integer, integer, integer) from public, anon, authenticated, service_role;
revoke all on function public.record_pilot_setup(uuid, timestamptz, timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.record_pilot_consent(uuid, text, boolean, text, text) from public, anon, authenticated, service_role;
revoke all on function public.open_pilot_issue(uuid, text, text, text, uuid) from public, anon, authenticated, service_role;
revoke all on function public.update_pilot_issue(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.record_pilot_interview(uuid, date, text, integer, text, text) from public, anon, authenticated, service_role;
revoke all on function public.flag_pilot_lead(uuid, uuid, text, text, boolean) from public, anon, authenticated, service_role;
revoke all on function public.record_pilot_weekly_review(uuid, date, text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.register_pilot_site(uuid, text, text, uuid) to authenticated;
grant execute on function public.set_pilot_status(uuid, text) to authenticated;
grant execute on function public.record_pilot_baseline(uuid, date, date, integer, integer, integer, integer) to authenticated;
grant execute on function public.record_pilot_setup(uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.record_pilot_consent(uuid, text, boolean, text, text) to authenticated;
grant execute on function public.open_pilot_issue(uuid, text, text, text, uuid) to authenticated;
grant execute on function public.update_pilot_issue(uuid, text) to authenticated;
grant execute on function public.record_pilot_interview(uuid, date, text, integer, text, text) to authenticated;
grant execute on function public.flag_pilot_lead(uuid, uuid, text, text, boolean) to authenticated;
grant execute on function public.record_pilot_weekly_review(uuid, date, text, jsonb) to authenticated;
