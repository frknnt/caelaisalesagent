import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import {
  MIN_SESSIONS,
  SETUP_LIMIT_MINUTES,
  TARGET_PAID_INTENT,
  TARGET_SITES,
  buildCohortSummary,
  buildPilotSiteMetrics,
  issueCategories,
  issueSeverities,
  verticals,
  type PilotSiteMetrics,
} from "@/lib/pilot/report";
import { loadPilotData } from "@/lib/pilot/repository";
import { submitPilotRecord } from "./actions";

export const metadata: Metadata = {
  title: "Pilot program",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const field =
  "focus-ring border-edge min-h-11 w-full border bg-paper px-3 py-2";
const notices: Record<string, string> = {
  register: "Pilot site registered.",
  baseline: "Baseline form metrics saved.",
  setup: "Setup time recorded.",
  consent: "Pilot consent recorded.",
  issue: "Issue opened.",
  "issue-status": "Issue updated.",
  interview: "Feedback interview recorded.",
  "lead-flag": "Lead verdict saved.",
  "weekly-review": "Weekly review snapshot saved.",
};
const errors: Record<string, string> = {
  PERMISSION_DENIED: "Your role cannot do this.",
  INTERVIEW_CONSENT_REQUIRED:
    "Record a granted feedback-interview consent before the interview.",
  UNKNOWN_LEAD: "That lead id has no tracked lead event on this site.",
  PILOT_RECORD_IMMUTABLE: "This record cannot be changed.",
  INVALID_INPUT: "Check the form values.",
  SAVE_FAILED: "Could not save. Check the values and try again.",
};
const pct = (value: number | null) =>
  value === null ? "—" : `${(value * 100).toFixed(1)}%`;
const label = (value: string) => value.replaceAll("_", " ");

function Stat({ name, value }: { name: string; value: ReactNode }) {
  return (
    <div className="border-edge border p-3">
      <dt className="text-label">{name}</dt>
      <dd className="mt-1 text-lg font-medium">{value}</dd>
    </div>
  );
}

function Select({
  name,
  options,
  labelText,
}: {
  name: string;
  options: readonly string[];
  labelText: string;
}) {
  return (
    <label className="block text-sm">
      {labelText}
      <select name={name} className={field} defaultValue={options[0]}>
        {options.map((option) => (
          <option key={option} value={option}>
            {label(option)}
          </option>
        ))}
      </select>
    </label>
  );
}

function TextField({
  name,
  labelText,
  type = "text",
  required = true,
}: {
  name: string;
  labelText: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="block text-sm">
      {labelText}
      <input name={name} type={type} required={required} className={field} />
    </label>
  );
}

function MiniForm({
  kind,
  pilotSiteId,
  title,
  children,
  button,
}: {
  kind: string;
  pilotSiteId: string;
  title: string;
  children: ReactNode;
  button: string;
}) {
  return (
    <form
      action={submitPilotRecord}
      className="border-edge grid gap-3 border p-3 sm:grid-cols-2"
    >
      <h4 className="font-medium sm:col-span-2">{title}</h4>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="pilotSiteId" value={pilotSiteId} />
      {children}
      <div className="sm:col-span-2">
        <SubmitButton label={button} pendingLabel="Saving" />
      </div>
    </form>
  );
}

function SiteMetrics({ metrics }: { metrics: PilotSiteMetrics }) {
  if (metrics.status === "no_data")
    return (
      <p className="text-muted mt-3 text-sm">
        No data yet. Metrics appear once the widget records events on this site.
      </p>
    );
  return (
    <>
      {metrics.status === "insufficient_sample" ? (
        <p className="text-muted mt-3 text-sm">
          Sample too small: {metrics.sessions}/{MIN_SESSIONS} sessions. Rates
          are shown for reference only and no lift is claimed.
        </p>
      ) : null}
      <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat name="Sessions" value={metrics.sessions} />
        <Stat name="Completion" value={pct(metrics.completionRate)} />
        <Stat name="Qualified leads" value={metrics.qualifiedLeads} />
        <Stat name="Bookings" value={metrics.bookings} />
        <Stat name="False / spam" value={pct(metrics.falseLeadRate)} />
        <Stat name="Dossier usage" value={pct(metrics.dossierUsageRate)} />
        <Stat
          name="Baseline completion"
          value={pct(metrics.baselineCompletionRate)}
        />
        <Stat
          name="Lift (points)"
          value={metrics.completionLiftPoints ?? "—"}
        />
      </dl>
    </>
  );
}

export default async function PilotPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/pilot");
    throw error;
  }
  const params = await searchParams;
  const windowKey = params.window === "week" ? "week" : "all";
  const data = await loadPilotData({
    organizationId: context.activeMembership.organization_id,
    windowDays: windowKey === "week" ? 7 : null,
  });
  const cohort = buildCohortSummary(data);
  const notice =
    typeof params.notice === "string" ? notices[params.notice] : null;
  const error =
    typeof params.error === "string"
      ? (errors[params.error] ?? errors.SAVE_FAILED)
      : null;
  const role = context.activeMembership.role;
  const canManage = role === "owner" || role === "admin";
  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <p className="text-label text-accent">Pilot program</p>
      <h1 className="text-h2 mt-2">10-site pilot and conversion validation</h1>
      <p className="text-muted mt-3 max-w-3xl">
        Records and weekly review for the pilot. Figures come from tracked
        events and recorded pilot rows only; internal test sites are listed but
        never count as pilot evidence.
      </p>
      {notice ? (
        <p role="status" className="border-edge mt-4 border p-3">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="border-edge mt-4 border p-3">
          {error}
        </p>
      ) : null}

      <section aria-labelledby="cohort" className="mt-8">
        <h2 id="cohort" className="text-h3">
          Cohort and exit criteria
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Stat
            name="Real pilot sites"
            value={`${cohort.realSites}/${TARGET_SITES}`}
          />
          <Stat name="Verticals (target 3-4)" value={cohort.verticalCount} />
          <Stat
            name={`Paid-continuation intent (target ${TARGET_PAID_INTENT})`}
            value={cohort.paidIntentSites}
          />
          <Stat
            name={`Setup measured (limit ${SETUP_LIMIT_MINUTES / 60} h)`}
            value={`${cohort.setupMeasured}/${cohort.realSites}${cohort.setupWorstMinutes === null ? "" : `, worst ${cohort.setupWorstMinutes} min`}`}
          />
          <Stat
            name="Critical security issues"
            value={cohort.criticalSecurityIssues}
          />
          <Stat name="Internal test sites" value={cohort.testSites} />
        </dl>
        <p className="mt-3" data-testid="closure-state">
          {cohort.closureReady
            ? "Exit criteria met."
            : `Exit criteria not met: ${cohort.blockers.join("; ")}.`}
        </p>
      </section>

      {canManage ? (
        <section aria-labelledby="register" className="mt-8">
          <h2 id="register" className="text-h3">
            Register a pilot site
          </h2>
          {data.availableSites.length === 0 ? (
            <p className="text-muted mt-2 text-sm">
              Every site in this workspace is already registered.
            </p>
          ) : (
            <form
              action={submitPilotRecord}
              className="mt-3 grid gap-3 sm:grid-cols-4"
            >
              <input type="hidden" name="kind" value="register" />
              <label className="block text-sm">
                Site
                <select name="siteId" className={field}>
                  {data.availableSites.map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.name}
                    </option>
                  ))}
                </select>
              </label>
              <Select
                name="vertical"
                options={verticals}
                labelText="Vertical"
              />
              <Select
                name="evidenceKind"
                options={["real_customer", "internal_test"]}
                labelText="Evidence kind"
              />
              <div className="flex items-end">
                <SubmitButton label="Register site" pendingLabel="Saving" />
              </div>
            </form>
          )}
        </section>
      ) : null}

      <section aria-labelledby="sites" className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="sites" className="text-h3">
            Pilot sites
          </h2>
          <nav aria-label="Report window" className="flex gap-4 text-sm">
            <Link className="focus-ring text-link" href="/app/pilot">
              All time
            </Link>
            <Link
              className="focus-ring text-link"
              href="/app/pilot?window=week"
            >
              Last 7 days
            </Link>
          </nav>
        </div>
        {data.sites.length === 0 ? (
          <p className="border-edge mt-3 border p-4" data-testid="empty-state">
            No pilot sites registered yet. Without real pilot data every report
            stays empty; nothing here is a placeholder.
          </p>
        ) : (
          <ul className="mt-3 grid gap-4">
            {data.sites.map((site) => {
              const metrics = buildPilotSiteMetrics({
                site,
                events: data.events,
                flags: data.flags,
                issues: data.issues,
              });
              const issues = data.issues.filter(
                (i) => i.pilotSiteId === site.id,
              );
              return (
                <li key={site.id} className="border-edge border p-4">
                  <h3 className="font-medium">
                    {data.siteNames.get(site.siteId) ?? site.siteId}{" "}
                    <span className="text-muted text-sm">
                      · {label(site.vertical)} · {label(site.status)} ·{" "}
                      {site.evidenceKind === "real_customer"
                        ? "real customer"
                        : "internal test (not pilot evidence)"}
                    </span>
                  </h3>
                  <p className="text-muted mt-1 text-sm">
                    Setup:{" "}
                    {metrics.setupMinutes === null
                      ? "not measured"
                      : `${metrics.setupMinutes} min`}{" "}
                    · Open issues: {metrics.openIssues} · Consents:{" "}
                    {
                      data.consents.filter((c) => c.pilotSiteId === site.id)
                        .length
                    }{" "}
                    · Weekly reviews:{" "}
                    {
                      data.reviews.filter((r) => r.pilotSiteId === site.id)
                        .length
                    }
                  </p>
                  <SiteMetrics metrics={metrics} />
                  {issues.length ? (
                    <ul className="mt-3 text-sm">
                      {issues.map((issue, index) => (
                        <li key={index}>
                          {label(issue.category)} · {issue.severity} ·{" "}
                          {issue.status}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <details className="mt-3">
                    <summary className="focus-ring min-h-11 cursor-pointer py-2">
                      Record pilot data
                    </summary>
                    <div className="mt-2 grid gap-3">
                      <MiniForm
                        kind="baseline"
                        pilotSiteId={site.id}
                        title="Baseline form metrics"
                        button="Save baseline"
                      >
                        <TextField
                          name="periodStart"
                          labelText="Period start"
                          type="date"
                        />
                        <TextField
                          name="periodEnd"
                          labelText="Period end"
                          type="date"
                        />
                        <TextField
                          name="views"
                          labelText="Form views"
                          type="number"
                        />
                        <TextField
                          name="starts"
                          labelText="Form starts"
                          type="number"
                        />
                        <TextField
                          name="completions"
                          labelText="Completions"
                          type="number"
                        />
                        <TextField
                          name="qualified"
                          labelText="Qualified leads"
                          type="number"
                        />
                      </MiniForm>
                      <MiniForm
                        kind="setup"
                        pilotSiteId={site.id}
                        title="Setup time"
                        button="Save setup time"
                      >
                        <TextField
                          name="startedAt"
                          labelText="Setup started"
                          type="datetime-local"
                        />
                        <TextField
                          name="completedAt"
                          labelText="Setup completed"
                          type="datetime-local"
                        />
                      </MiniForm>
                      <MiniForm
                        kind="consent"
                        pilotSiteId={site.id}
                        title="Pilot consent"
                        button="Record consent"
                      >
                        <Select
                          name="purpose"
                          options={[
                            "pilot_participation",
                            "feedback_interview",
                            "case_study",
                          ]}
                          labelText="Purpose"
                        />
                        <Select
                          name="granted"
                          options={["yes", "no"]}
                          labelText="Granted"
                        />
                        <TextField
                          name="textVersion"
                          labelText="Text version"
                        />
                        <Select
                          name="source"
                          options={[
                            "contract",
                            "email_confirmation",
                            "dashboard",
                            "meeting_notes",
                          ]}
                          labelText="Source"
                        />
                      </MiniForm>
                      <MiniForm
                        kind="issue"
                        pilotSiteId={site.id}
                        title="Issue (no personal data in the title)"
                        button="Open issue"
                      >
                        <Select
                          name="category"
                          options={issueCategories}
                          labelText="Category"
                        />
                        <Select
                          name="severity"
                          options={issueSeverities}
                          labelText="Severity"
                        />
                        <TextField name="title" labelText="Title" />
                      </MiniForm>
                      <MiniForm
                        kind="interview"
                        pilotSiteId={site.id}
                        title="Feedback interview"
                        button="Record interview"
                      >
                        <TextField
                          name="interviewedOn"
                          labelText="Interview date"
                          type="date"
                        />
                        <Select
                          name="paidContinuation"
                          options={["yes", "maybe", "no", "undecided"]}
                          labelText="Paid continuation"
                        />
                        <TextField
                          name="easeScore"
                          labelText="Ease score (1-5)"
                          type="number"
                        />
                        <Select
                          name="topBlocker"
                          options={issueCategories}
                          labelText="Top blocker"
                        />
                        <TextField
                          name="notes"
                          labelText="Notes (no personal data)"
                          required={false}
                        />
                      </MiniForm>
                      <MiniForm
                        kind="lead-flag"
                        pilotSiteId={site.id}
                        title="Lead verdict and sales feedback"
                        button="Save verdict"
                      >
                        <TextField name="leadId" labelText="Lead id" />
                        <Select
                          name="verdict"
                          options={["valid", "false_lead", "spam"]}
                          labelText="Verdict"
                        />
                        <Select
                          name="salesFeedback"
                          options={[
                            "useful",
                            "neutral",
                            "not_useful",
                            "no_contact",
                          ]}
                          labelText="Sales feedback"
                        />
                        <Select
                          name="dossierUsed"
                          options={["no", "yes"]}
                          labelText="Dossier used"
                        />
                      </MiniForm>
                      <MiniForm
                        kind="weekly-review"
                        pilotSiteId={site.id}
                        title="Weekly review (saves the last-7-day numbers)"
                        button="Save weekly review"
                      >
                        <TextField name="summary" labelText="Review summary" />
                      </MiniForm>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </PageContainer>
  );
}
