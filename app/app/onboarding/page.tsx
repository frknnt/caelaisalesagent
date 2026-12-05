import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import {
  canWorkOn,
  completedCount,
  currentStep,
  onboardingSteps,
  parseOnboardingStatus,
  stepLabels,
  type OnboardingStatus,
  type OnboardingStep,
} from "@/lib/onboarding/steps";
import {
  isTemplatePackKey,
  templatePackKeys,
  templatePacks,
} from "@/lib/onboarding/template-packs";
import { createClient } from "@/lib/supabase/server";
import {
  addPackKnowledge,
  approvePackKnowledge,
  configureRoute,
  publishOnboarding,
  publishPackResult,
  publishPackSchema,
  retrySiteInstall,
  runOnboardingPreview,
  savePackAgent,
  startOnboarding,
} from "./actions";

export const metadata: Metadata = {
  title: "Onboarding",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const input =
  "focus-ring border-edge min-h-11 w-full border bg-paper px-3 py-2";
const label = "grid gap-1 text-sm font-medium";

function SiteField({ siteId }: { siteId: string }) {
  return <input type="hidden" name="siteId" value={siteId} />;
}

function StepSection({
  step,
  index,
  status,
  children,
}: {
  step: OnboardingStep;
  index: number;
  status: OnboardingStatus;
  children: ReactNode;
}) {
  const open = canWorkOn(status, step);
  const state = status[step] ? "Complete" : open ? "To do" : "Locked";
  return (
    <section
      aria-labelledby={`step-${step}`}
      className="border-line border bg-paper p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`step-${step}`} className="text-xl font-medium">
          {index + 1}. {stepLabels[step]}
        </h2>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            status[step]
              ? "bg-mint-soft text-mint-ink"
              : open
                ? "bg-amber-soft text-amber-ink"
                : "bg-black/5 text-body"
          }`}
        >
          {state}
        </span>
      </div>
      {open ? (
        <div className="mt-4 grid gap-4">{children}</div>
      ) : (
        <p className="text-body mt-3 text-sm">
          Locked until every earlier step is complete.
        </p>
      )}
    </section>
  );
}

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization();
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/onboarding");
    throw error;
  }
  const params = await searchParams;
  const role = context.activeMembership.role;
  const canStart = hasPermission(role, "organization:update");
  const canEdit = hasPermission(role, "agent:manage");
  const client = await createClient();
  const { data: runs, error: runsError } = await client
    .from("onboarding_runs")
    .select("site_id, template_key, status, created_at, sites(name)")
    .eq("organization_id", context.activeMembership.organization_id)
    .order("created_at", { ascending: false });
  if (runsError) throw new Error("ONBOARDING_RUNS_UNAVAILABLE");
  const requested = typeof params.site === "string" ? params.site : "";
  const run = runs?.find((item) => item.site_id === requested) ?? null;
  const notice = typeof params.notice === "string" ? params.notice : "";
  const error = typeof params.error === "string" ? params.error : "";

  return (
    <PageContainer width="wide" className="py-10">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display-sm">Launch checklist</h1>
          <p className="text-body mt-2 max-w-2xl">
            Eight ordered steps take a new site from empty to a published agent.
            A step opens only when the steps before it are complete, and
            publishing re-checks every step.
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
          className="border-mint bg-mint-soft text-mint-ink mb-5 border px-4 py-3"
        >
          {notice}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="border-rose-ink bg-rose-soft text-rose-ink mb-5 border px-4 py-3"
        >
          {error}
        </p>
      ) : null}
      {run && isTemplatePackKey(run.template_key) ? (
        <RunChecklist
          siteId={run.site_id}
          siteName={run.sites?.name ?? "Site"}
          packKey={run.template_key}
          canEdit={canEdit}
          canStart={canStart}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(18rem,0.8fr)]">
          <section
            aria-labelledby="new-run-title"
            className="border-line border bg-paper p-5 sm:p-7"
          >
            <h2 id="new-run-title" className="text-2xl font-medium">
              Start a new site
            </h2>
            {canStart ? (
              <form action={startOnboarding} className="mt-5 grid gap-5">
                <fieldset className="grid gap-3">
                  <legend className="mb-2 text-sm font-medium">
                    Template pack
                  </legend>
                  {templatePackKeys.map((key, index) => (
                    <label
                      key={key}
                      className="border-line flex min-h-11 cursor-pointer items-start gap-3 border p-3 has-[:checked]:border-ink"
                    >
                      <input
                        type="radio"
                        name="templateKey"
                        value={key}
                        defaultChecked={index === 0}
                        className="focus-ring mt-1 size-4"
                      />
                      <span>
                        <span className="block font-medium">
                          {templatePacks[key].label}
                        </span>
                        <span className="text-body block text-sm">
                          {templatePacks[key].summary}
                        </span>
                      </span>
                    </label>
                  ))}
                </fieldset>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={label}>
                    Site name
                    <input
                      className={input}
                      name="siteName"
                      required
                      minLength={2}
                      maxLength={120}
                      autoComplete="organization"
                    />
                  </label>
                  <label className={label}>
                    Public name (shown in the widget)
                    <input
                      className={input}
                      name="publicName"
                      maxLength={120}
                    />
                  </label>
                  <label className={`${label} md:col-span-2`}>
                    Website hostname
                    <input
                      className={input}
                      name="hostname"
                      required
                      inputMode="url"
                      placeholder="www.example.com"
                      aria-describedby="hostname-help"
                    />
                    <span id="hostname-help" className="text-body text-xs">
                      A 30-day preview domain and install key are created.
                      Production domain verification follows the install
                      runbook.
                    </span>
                  </label>
                </div>
                <SubmitButton label="Create site" pendingLabel="Creating…" />
              </form>
            ) : (
              <p className="text-body mt-3">
                Only an owner or admin can start a new site.
              </p>
            )}
          </section>
          <section
            aria-labelledby="runs-title"
            className="border-line border bg-paper p-5 sm:p-7"
          >
            <h2 id="runs-title" className="text-2xl font-medium">
              Checklists
            </h2>
            {runs && runs.length > 0 ? (
              <ul className="mt-4 grid gap-2">
                {runs.map((item) => (
                  <li key={item.site_id}>
                    <Link
                      href={`/app/onboarding?site=${item.site_id}`}
                      className="focus-ring text-link inline-flex min-h-11 items-center"
                    >
                      {item.sites?.name ?? "Site"} ·{" "}
                      {item.status === "published"
                        ? "Published"
                        : "In progress"}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body mt-3">No onboarding checklist yet.</p>
            )}
          </section>
        </div>
      )}
    </PageContainer>
  );
}

async function RunChecklist({
  siteId,
  siteName,
  packKey,
  canEdit,
  canStart,
}: {
  siteId: string;
  siteName: string;
  packKey: (typeof templatePackKeys)[number];
  canEdit: boolean;
  canStart: boolean;
}) {
  const pack = templatePacks[packKey];
  const client = await createClient();
  const [statusResult, sources, domains, agent, evidence] = await Promise.all([
    client.rpc("onboarding_status", { p_site_id: siteId }),
    client
      .from("knowledge_sources")
      .select("id, name, status, publication_status")
      .eq("site_id", siteId)
      .order("created_at"),
    client.from("domains").select("hostname, expires_at").eq("site_id", siteId),
    client
      .from("agents")
      .select("draft_version_id, published_version_id")
      .eq("site_id", siteId)
      .maybeSingle(),
    client
      .from("onboarding_preview_evidence")
      .select("id, prompt, reply, passed, agent_version_id, created_at")
      .eq("site_id", siteId)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);
  if (statusResult.error) throw new Error("ONBOARDING_STATUS_UNAVAILABLE");
  const status = parseOnboardingStatus(statusResult.data);
  const active = currentStep(status);
  const editable = (node: ReactNode) =>
    canEdit ? (
      node
    ) : (
      <p className="text-body text-sm">Your role can view this checklist.</p>
    );

  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <nav
        aria-label="Checklist progress"
        className="lg:sticky lg:top-6 lg:self-start"
      >
        <p className="text-sm font-medium">
          {siteName} · {pack.label}
        </p>
        <p className="text-body mt-1 text-sm">
          {completedCount(status)} of {onboardingSteps.length} complete
        </p>
        <ol className="mt-3 grid gap-1">
          {onboardingSteps.map((step, index) => (
            <li key={step}>
              <a
                href={`#step-${step}`}
                aria-current={
                  step === active && !status.publish ? "step" : undefined
                }
                className="focus-ring flex min-h-11 items-center gap-2 px-2 aria-[current=step]:bg-black/5"
              >
                <span aria-hidden="true">{status[step] ? "✓" : index + 1}</span>
                <span>{stepLabels[step]}</span>
                <span className="sr-only">
                  {status[step] ? "complete" : "not complete"}
                </span>
              </a>
            </li>
          ))}
        </ol>
        <Link
          href="/app/onboarding"
          className="focus-ring text-link mt-3 inline-flex min-h-11 items-center"
        >
          All checklists
        </Link>
      </nav>
      <div className="grid gap-4">
        <StepSection step="site" index={0} status={status}>
          {status.site ? (
            <p className="text-sm">
              Preview domain:{" "}
              {(domains.data ?? []).map((item) => item.hostname).join(", ")}.
              Install instructions are in the widget install runbook.
            </p>
          ) : canStart ? (
            <form action={retrySiteInstall} className="grid gap-3 sm:max-w-md">
              <SiteField siteId={siteId} />
              <label className={label}>
                Website hostname
                <input
                  className={input}
                  name="hostname"
                  required
                  defaultValue={domains.data?.[0]?.hostname ?? ""}
                />
              </label>
              <SubmitButton
                label="Create install key"
                pendingLabel="Creating…"
              />
            </form>
          ) : (
            <p className="text-body text-sm">
              An owner or admin finishes this step.
            </p>
          )}
        </StepSection>

        <StepSection step="knowledge" index={1} status={status}>
          {(sources.data ?? []).length > 0 ? (
            <ul className="grid gap-2">
              {(sources.data ?? []).map((source) => (
                <li
                  key={source.id}
                  className="border-line flex flex-wrap items-center justify-between gap-3 border p-3"
                >
                  <span>
                    {source.name}{" "}
                    <span className="text-body text-sm">
                      ({source.status}, {source.publication_status})
                    </span>
                  </span>
                  {canEdit &&
                  source.status === "ready" &&
                  source.publication_status !== "approved" ? (
                    <form action={approvePackKnowledge}>
                      <SiteField siteId={siteId} />
                      <input type="hidden" name="sourceId" value={source.id} />
                      <SubmitButton label="Approve" pendingLabel="Approving…" />
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body text-sm">No knowledge source yet.</p>
          )}
          {!status.knowledge
            ? editable(
                <form action={addPackKnowledge} className="grid gap-3">
                  <SiteField siteId={siteId} />
                  <label className={label}>
                    Demo knowledge (edit before adding)
                    <textarea
                      className={`${input} min-h-32`}
                      name="text"
                      required
                      defaultValue={pack.knowledge.text}
                    />
                  </label>
                  <SubmitButton label="Add knowledge" pendingLabel="Queuing…" />
                </form>,
              )
            : null}
        </StepSection>

        <StepSection step="agent" index={2} status={status}>
          {editable(
            <form action={savePackAgent} className="grid gap-3 md:grid-cols-2">
              <SiteField siteId={siteId} />
              <label className={label}>
                Agent name
                <input
                  className={input}
                  name="agentName"
                  required
                  defaultValue={pack.agent.agentName}
                />
              </label>
              <label className={`${label} md:col-span-2`}>
                Welcome message (must say it is an AI)
                <textarea
                  className={`${input} min-h-20`}
                  name="welcomeMessage"
                  required
                  defaultValue={pack.agent.welcomeMessage}
                />
              </label>
              <div className="md:col-span-2">
                <SubmitButton
                  label={status.agent ? "Save new draft" : "Save agent draft"}
                  pendingLabel="Saving…"
                />
              </div>
            </form>,
          )}
          <p className="text-body text-sm">
            Advanced settings stay in{" "}
            <Link
              className="focus-ring text-link"
              href={`/app/agent?site=${siteId}`}
            >
              agent settings
            </Link>
            . A new draft needs a new preview test.
          </p>
        </StepSection>

        <StepSection step="schema" index={3} status={status}>
          <p className="text-sm">
            Pack form: {pack.schema.title} ({pack.schema.fields.length} fields).
          </p>
          {!status.schema
            ? editable(
                <form action={publishPackSchema}>
                  <SiteField siteId={siteId} />
                  <SubmitButton
                    label="Publish lead form"
                    pendingLabel="Publishing…"
                  />
                </form>,
              )
            : null}
        </StepSection>

        <StepSection step="result" index={4} status={status}>
          <p className="text-sm">Pack result: {pack.result.name}.</p>
          {!status.result
            ? editable(
                <form action={publishPackResult}>
                  <SiteField siteId={siteId} />
                  <SubmitButton
                    label="Publish instant result"
                    pendingLabel="Publishing…"
                  />
                </form>,
              )
            : null}
        </StepSection>

        <StepSection step="route" index={5} status={status}>
          {editable(
            <form action={configureRoute} className="grid gap-3 sm:max-w-md">
              <SiteField siteId={siteId} />
              <label className={label}>
                Human handoff page (https)
                <input
                  className={input}
                  name="handoffUrl"
                  required
                  inputMode="url"
                  placeholder="https://www.example.com/contact"
                />
              </label>
              <SubmitButton label="Save routing" pendingLabel="Saving…" />
            </form>,
          )}
        </StepSection>

        <StepSection step="test" index={6} status={status}>
          {editable(
            <form action={runOnboardingPreview} className="grid gap-3">
              <SiteField siteId={siteId} />
              <label className={label}>
                Test message
                <input
                  className={input}
                  name="message"
                  required
                  maxLength={1000}
                  defaultValue={pack.previewPrompt}
                />
              </label>
              <SubmitButton label="Run preview" pendingLabel="Running…" />
            </form>,
          )}
          {(evidence.data ?? []).length > 0 ? (
            <div>
              <h3 className="text-base font-medium">Stored preview evidence</h3>
              <ul className="mt-2 grid gap-2">
                {(evidence.data ?? []).map((item) => (
                  <li key={item.id} className="border-line border p-3 text-sm">
                    <p>
                      <span className="font-medium">
                        {item.passed ? "Passed" : "Failed"}
                      </span>{" "}
                      ·{" "}
                      {item.agent_version_id ===
                      (agent.data?.draft_version_id ??
                        agent.data?.published_version_id)
                        ? "current version"
                        : "earlier version"}
                    </p>
                    <p className="mt-1">Q: {item.prompt}</p>
                    <p className="text-body mt-1">A: {item.reply}</p>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-body text-sm">No preview evidence yet.</p>
          )}
        </StepSection>

        <StepSection step="publish" index={7} status={status}>
          {status.publish ? (
            <p className="text-sm">
              Published. Live agent changes now go through{" "}
              <Link
                className="focus-ring text-link"
                href={`/app/agent?site=${siteId}`}
              >
                agent settings
              </Link>{" "}
              with rollback.
            </p>
          ) : (
            editable(
              <form action={publishOnboarding}>
                <SiteField siteId={siteId} />
                <SubmitButton
                  label="Publish agent"
                  pendingLabel="Publishing…"
                />
              </form>,
            )
          )}
        </StepSection>
      </div>
    </div>
  );
}
