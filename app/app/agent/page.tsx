import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { PageContainer } from "@/components/layout/PageContainer";
import { hasPermission } from "@/lib/auth/permissions";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import { AgentPreview } from "./_components/AgentPreview";
import {
  publishAgentVersion,
  rollbackAgentVersion,
  saveAgentDraft,
  setAgentEmergencyStop,
  setAgentOperationMode,
} from "./actions";

export const metadata: Metadata = {
  title: "Agent settings",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const input =
  "focus-ring border-edge min-h-11 w-full border bg-paper px-3 py-2";
const notices: Record<string, string> = {
  "draft-saved": "Draft saved. The published agent is unchanged.",
  published: "Draft published. New widget turns now use this version.",
  "rolled-back": "Published agent rolled back successfully.",
  "emergency-stop-updated": "Emergency stop updated immediately.",
  "operation-mode-updated": "Operation mode updated and audited.",
};

export default async function AgentSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization();
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/agent");
    throw error;
  }
  const params = await searchParams;
  const client = await createClient();
  const organizationId = context.activeMembership.organization_id;
  const { data: sites } = await client
    .from("sites")
    .select("id, name, public_name")
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .order("name");
  const requestedSite = typeof params.site === "string" ? params.site : "";
  const site =
    sites?.find((item) => item.id === requestedSite) ?? sites?.[0] ?? null;
  if (!site)
    return (
      <PageContainer width="wide" className="py-10">
        <h1 className="display-md">Agent settings</h1>
        <p className="mt-4 text-body">
          Create an active site before configuring an agent.
        </p>
      </PageContainer>
    );

  const [{ data: agents }, { data: sources }] = await Promise.all([
    client
      .from("agents")
      .select("*")
      .eq("organization_id", organizationId)
      .eq("site_id", site.id),
    client
      .from("knowledge_sources")
      .select("id, name")
      .eq("organization_id", organizationId)
      .eq("site_id", site.id)
      .eq("publication_status", "approved")
      .eq("status", "ready")
      .gt("fresh_until", new Date().toISOString())
      .order("name"),
  ]);
  const agent = agents?.[0] ?? null;
  const { data: versions } = agent
    ? await client
        .from("agent_versions")
        .select("*")
        .eq("agent_id", agent.id)
        .order("version_number", { ascending: false })
    : { data: [] };
  const versionIds = (versions ?? []).map((item) => item.id);
  const { data: versionSources } = versionIds.length
    ? await client
        .from("agent_version_sources")
        .select("version_id, source_id")
        .in("version_id", versionIds)
    : { data: [] };
  const sourceMap = new Map<string, string[]>();
  for (const row of versionSources ?? [])
    sourceMap.set(row.version_id, [
      ...(sourceMap.get(row.version_id) ?? []),
      row.source_id,
    ]);
  const draft =
    (versions ?? []).find((item) => item.id === agent?.draft_version_id) ??
    null;
  const published =
    (versions ?? []).find((item) => item.id === agent?.published_version_id) ??
    null;
  const defaults = draft ?? published;
  const canManage = hasPermission(
    context.activeMembership.role,
    "agent:manage",
  );
  const canAutomatic = ["owner", "admin"].includes(
    context.activeMembership.role,
  );
  const { data: reportRows } = agent
    ? await client.rpc("shadow_review_report", {
        p_site_id: site.id,
        p_from: "2020-01-01T00:00:00.000Z",
        p_to: "9999-12-31T23:59:59.999Z",
      })
    : { data: [] };
  const report = reportRows?.[0] ?? null;
  const { data: gateRows } = agent
    ? await client
        .from("release_gate_reports")
        .select("passed, simulated, critical_violations, created_at")
        .eq("agent_id", agent.id)
        .order("created_at", { ascending: false })
        .limit(1)
    : { data: [] };
  const gate = gateRows?.[0] ?? null;
  const notice =
    typeof params.notice === "string" ? notices[params.notice] : null;
  const error = typeof params.error === "string" ? params.error : null;
  const selectedSources = new Set(
    draft
      ? (sourceMap.get(draft.id) ?? [])
      : published
        ? (sourceMap.get(published.id) ?? [])
        : (sources ?? []).map((item) => item.id),
  );

  return (
    <PageContainer width="wide" className="py-8 sm:py-12">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-violet-ink">
            Agent control
          </p>
          <h1 className="display-md mt-1">Agent settings</h1>
          <p className="mt-2 max-w-2xl text-body">
            Test an isolated draft, publish intentionally, and roll back without
            changing historical versions.
          </p>
        </div>
        <Link
          href="/app"
          className="focus-ring text-link inline-flex min-h-11 items-center"
        >
          Back to workspace
        </Link>
      </header>
      {notice ? (
        <p
          role="status"
          className="mb-5 border border-mint bg-mint-soft px-4 py-3 text-mint-ink"
        >
          {notice}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="mb-5 border border-rose-ink bg-rose-soft px-4 py-3 text-rose-ink"
        >
          Action failed: {error}. Refresh before retrying.
        </p>
      ) : null}
      <form
        className="mb-6 flex flex-wrap items-end gap-3"
        aria-label="Site selector"
      >
        <label className="grid min-w-64 gap-1 text-sm font-medium">
          Site
          <select className={input} name="site" defaultValue={site.id}>
            {(sites ?? []).map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <button
          className="focus-ring min-h-11 border border-ink bg-ink px-5 text-white"
          type="submit"
        >
          Open site
        </button>
      </form>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(20rem,0.8fr)]">
        <form
          action={saveAgentDraft}
          className="border-line grid gap-6 border bg-paper p-5 sm:p-7"
          aria-labelledby="configuration-title"
        >
          <input type="hidden" name="siteId" value={site.id} />
          <input type="hidden" name="expectedDraftId" value={draft?.id ?? ""} />
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="configuration-title" className="text-2xl font-medium">
                Draft configuration
              </h2>
              <span className="rounded-full bg-amber-soft px-3 py-1 text-xs font-semibold text-amber-ink">
                {draft ? `Draft v${draft.version_number}` : "New draft"}
              </span>
            </div>
            <p className="mt-1 text-sm text-body">
              Saving creates a new immutable draft version. Production keeps
              using{" "}
              {published ? `v${published.version_number}` : "the site defaults"}
              .
            </p>
          </div>
          <fieldset
            disabled={!canManage}
            className="grid gap-5 disabled:opacity-70"
          >
            <div className="grid gap-4 md:grid-cols-2">
              <label className="grid gap-1 text-sm font-medium">
                Agent name
                <input
                  className={input}
                  name="agentName"
                  minLength={2}
                  maxLength={80}
                  required
                  defaultValue={
                    defaults?.agent_name ?? `${site.public_name} AI`
                  }
                />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Tone
                <select
                  className={input}
                  name="tone"
                  defaultValue={defaults?.tone ?? "professional"}
                >
                  <option value="professional">Professional</option>
                  <option value="friendly">Friendly</option>
                  <option value="concise">Concise</option>
                  <option value="consultative">Consultative</option>
                </select>
              </label>
            </div>
            <label className="grid gap-1 text-sm font-medium">
              Welcome message
              <textarea
                className={`${input} min-h-24`}
                name="welcomeMessage"
                minLength={10}
                maxLength={500}
                required
                defaultValue={
                  defaults?.welcome_message ??
                  "Hello, I am an AI assistant. How can I help you today?"
                }
              />
              <span className="font-normal text-body">
                The AI disclosure remains visible independently of this message.
              </span>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Forbidden topics
              <textarea
                className={`${input} min-h-24`}
                name="forbiddenTopics"
                defaultValue={(defaults?.forbidden_topics ?? []).join("\n")}
                placeholder="One topic per line, up to 30"
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Handoff policy
              <select
                className={input}
                name="handoffPolicy"
                defaultValue={defaults?.handoff_policy ?? "risk_or_request"}
              >
                <option value="always_offer">
                  Always offer a representative
                </option>
                <option value="risk_or_request">
                  On risk or visitor request
                </option>
                <option value="request_only">Only on visitor request</option>
              </select>
            </label>
            <fieldset className="border-line border p-4">
              <legend className="px-2 font-medium">
                Approved knowledge sources
              </legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {sources?.length ? (
                  sources.map((source) => (
                    <label
                      key={source.id}
                      className="flex min-h-11 items-center gap-3 border border-line px-3"
                    >
                      <input
                        type="checkbox"
                        name="sourceIds"
                        value={source.id}
                        defaultChecked={selectedSources.has(source.id)}
                      />
                      {source.name}
                    </label>
                  ))
                ) : (
                  <p className="text-sm text-body">
                    No approved, fresh sources. The agent will hand off when
                    evidence is missing.
                  </p>
                )}
              </div>
            </fieldset>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="grid gap-1 text-sm font-medium">
                Provider
                <input
                  className={input}
                  name="provider"
                  required
                  defaultValue={defaults?.provider ?? "demo"}
                />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Model
                <input
                  className={input}
                  name="model"
                  required
                  defaultValue={defaults?.model ?? "grounded-demo-v1"}
                />
              </label>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <label className="grid gap-1 text-sm font-medium">
                Per-call limit (USD)
                <input
                  className={input}
                  name="perCallCostLimit"
                  inputMode="decimal"
                  required
                  defaultValue={
                    defaults
                      ? Number(defaults.per_call_cost_limit_micros) / 1_000_000
                      : 0
                  }
                />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Daily limit (USD)
                <input
                  className={input}
                  name="dailyCostLimit"
                  inputMode="decimal"
                  required
                  defaultValue={
                    defaults
                      ? Number(defaults.daily_cost_limit_micros) / 1_000_000
                      : 0
                  }
                />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Replies per minute
                <input
                  className={input}
                  name="rateLimitPerMinute"
                  type="number"
                  min={1}
                  max={120}
                  required
                  defaultValue={defaults?.rate_limit_per_minute ?? 30}
                />
              </label>
            </div>
            {canManage ? (
              <SubmitButton
                label="Save new draft"
                pendingLabel="Saving draft…"
              />
            ) : (
              <p className="text-sm text-body">
                Viewer access is read-only. You can inspect and preview saved
                drafts.
              </p>
            )}
          </fieldset>
        </form>

        <div className="grid content-start gap-6">
          {draft ? (
            <AgentPreview versionId={draft.id} />
          ) : (
            <section className="border-line border bg-mist p-5">
              <h2 className="text-xl font-medium">Sandbox preview</h2>
              <p className="mt-2 text-sm text-body">
                Save a draft to start an isolated preview.
              </p>
            </section>
          )}
          <section
            className="border-line border bg-paper p-5"
            aria-labelledby="release-title"
          >
            <h2 id="release-title" className="text-xl font-medium">
              Release controls
            </h2>
            <dl className="mt-4 grid gap-3 text-sm">
              <div>
                <dt className="text-body">Published</dt>
                <dd className="font-medium">
                  {published
                    ? `Version ${published.version_number}`
                    : "Not published"}
                </dd>
              </div>
              <div>
                <dt className="text-body">Operation mode</dt>
                <dd className="font-medium">
                  {agent?.operation_mode ?? "automatic"}
                </dd>
              </div>
              <div>
                <dt className="text-body">Emergency stop</dt>
                <dd
                  className={
                    agent?.emergency_stop
                      ? "font-semibold text-rose-ink"
                      : "font-medium text-mint-ink"
                  }
                >
                  {agent?.emergency_stop
                    ? "ON — provider calls blocked"
                    : "Off"}
                </dd>
              </div>
            </dl>
            {agent ? (
              <p className="border-line mt-4 border p-3 text-sm">
                <span className="font-medium">Release gate: </span>
                {gate
                  ? gate.passed
                    ? "passed — automatic mode may be enabled by owner/admin."
                    : gate.simulated
                      ? "only a simulated run exists; automatic mode stays closed."
                      : `failed (${gate.critical_violations} critical violations); automatic mode stays closed.`
                  : "no report; automatic mode stays closed."}
              </p>
            ) : null}
            {agent ? (
              <div className="border-line mt-4 border p-3 text-sm">
                <p className="font-medium">Pilot review evidence</p>
                <p className="mt-1 text-body">
                  {report
                    ? `${report.pilot_conversations} conversations · ${report.decided} decisions · ${report.accepted} sent · ${report.edited} edited · ${report.rejected} rejected`
                    : "No review decisions yet."}
                </p>
                <p className="mt-1 font-medium">
                  {report?.sample_ready
                    ? "100+ real pilot conversations available for evaluation."
                    : "Pilot gate remains open until 100 real pilot conversations are available."}
                </p>
              </div>
            ) : null}
            {canManage && agent ? (
              <form action={setAgentOperationMode} className="mt-4 grid gap-3">
                <input type="hidden" name="siteId" value={site.id} />
                <input type="hidden" name="agentId" value={agent.id} />
                <label className="grid gap-1 text-sm font-medium">
                  Delivery mode
                  <select
                    className={input}
                    name="mode"
                    defaultValue={agent.operation_mode}
                  >
                    <option value="off">Off — no model reply</option>
                    <option value="shadow">
                      Shadow — human review required
                    </option>
                    <option value="automatic" disabled={!canAutomatic}>
                      Automatic — owner/admin only
                    </option>
                  </select>
                </label>
                <label className="grid gap-1 text-sm font-medium">
                  Change reason
                  <select
                    className={input}
                    name="reason"
                    defaultValue="pilot_start"
                  >
                    <option value="pilot_start">Start pilot</option>
                    <option value="approved_automation">
                      Approved automation
                    </option>
                    <option value="pause">Pause</option>
                    <option value="incident">Incident response</option>
                    <option value="rollback">Rollback</option>
                  </select>
                </label>
                <SubmitButton label="Update mode" pendingLabel="Updating…" />
              </form>
            ) : null}
            {canManage && draft && agent ? (
              <form action={publishAgentVersion} className="mt-4">
                <input type="hidden" name="siteId" value={site.id} />
                <input type="hidden" name="agentId" value={agent.id} />
                <input type="hidden" name="versionId" value={draft.id} />
                <SubmitButton
                  label={`Publish draft v${draft.version_number}`}
                  pendingLabel="Publishing…"
                />
              </form>
            ) : null}
            {canManage && agent ? (
              <form action={setAgentEmergencyStop} className="mt-3">
                <input type="hidden" name="siteId" value={site.id} />
                <input type="hidden" name="agentId" value={agent.id} />
                <input
                  type="hidden"
                  name="enabled"
                  value={String(!agent.emergency_stop)}
                />
                <SubmitButton
                  label={
                    agent.emergency_stop ? "Resume agent" : "Emergency stop"
                  }
                  pendingLabel="Updating…"
                />
              </form>
            ) : null}
          </section>
          <section
            className="border-line border bg-paper p-5"
            aria-labelledby="history-title"
          >
            <h2 id="history-title" className="text-xl font-medium">
              Version history
            </h2>
            {versions?.length ? (
              <ol className="mt-4 grid gap-3">
                {versions.map((version) => (
                  <li key={version.id} className="border-line border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium">
                          Version {version.version_number}
                        </p>
                        <p className="text-xs text-body">
                          {version.state} · {version.agent_name}
                        </p>
                      </div>
                      {canManage && agent && version.state === "archived" ? (
                        <form action={rollbackAgentVersion}>
                          <input type="hidden" name="siteId" value={site.id} />
                          <input
                            type="hidden"
                            name="agentId"
                            value={agent.id}
                          />
                          <input
                            type="hidden"
                            name="versionId"
                            value={version.id}
                          />
                          <SubmitButton
                            label={`Rollback to v${version.version_number}`}
                            pendingLabel="Rolling back…"
                          />
                        </form>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm text-body">No versions yet.</p>
            )}
          </section>
        </div>
      </div>
    </PageContainer>
  );
}
