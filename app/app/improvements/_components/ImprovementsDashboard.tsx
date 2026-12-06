import Link from "next/link";

import { Panel } from "@/components/ui/Panel";
import type { Bottleneck } from "@/lib/improvements/suggestions";
import type { ImprovementProposal } from "@/lib/improvements/types";

import {
  createSuggestionDraft,
  generatePromptDraft,
  publishProposal,
  rejectProposal,
  rollbackProposal,
} from "../actions";

const button =
  "focus-ring min-h-11 rounded-full border border-black px-4 text-sm font-semibold";
const primary =
  "focus-ring min-h-11 rounded-full bg-black px-5 text-sm font-semibold text-white";
const input =
  "focus-ring border-line mt-2 min-h-11 w-full rounded-lg border bg-white px-3 py-2";

const notices: Record<string, { tone: "ok" | "error"; text: string }> = {
  draft_created: {
    tone: "ok",
    text: "Draft created. Nothing changed for visitors; review it below.",
  },
  published: {
    tone: "ok",
    text: "Published as a new form version. Open sessions keep their version.",
  },
  rejected: { tone: "ok", text: "Draft rejected. Nothing was published." },
  rolled_back: {
    tone: "ok",
    text: "Rolled back to the previous published version.",
  },
  draft_invalid: {
    tone: "error",
    text: "The generated draft failed validation and was discarded. Nothing was saved. Try a more specific request.",
  },
  draft_unavailable: {
    tone: "error",
    text: "The AI drafter is unavailable (stopped, over budget or failed). Nothing was saved or published.",
  },
  prompt_invalid: {
    tone: "error",
    text: "Describe the form in 10 to 2000 characters.",
  },
  suggestion_unavailable: {
    tone: "error",
    text: "That suggestion no longer has enough evidence. Nothing was saved.",
  },
  name_taken: {
    tone: "error",
    text: "A form with that name already exists on this site. Choose another name.",
  },
  improvement_high_risk_requires_admin: {
    tone: "error",
    text: "High-risk changes are published by an owner or admin.",
  },
  improvement_risk_unacknowledged: {
    tone: "error",
    text: "Acknowledge every risk flag before publishing.",
  },
  improvement_quality_failed: {
    tone: "error",
    text: "This draft failed the quality evaluation and cannot be published.",
  },
  improvement_proposal_stale: {
    tone: "error",
    text: "The form changed after this draft was made. Create a new draft from the current version.",
  },
  improvement_draft_in_progress: {
    tone: "error",
    text: "The form has an unpublished manual draft. Publish or discard it first.",
  },
  improvement_note_required: {
    tone: "error",
    text: "Add a short review note (at least 5 characters).",
  },
  improvement_rollback_unavailable: {
    tone: "error",
    text: "A new form has no earlier version to roll back to.",
  },
  improvement_transition_invalid: {
    tone: "error",
    text: "This proposal was already decided.",
  },
  improvement_permission_denied: {
    tone: "error",
    text: "Your role cannot make this change.",
  },
  invalid_input: { tone: "error", text: "Check the form and try again." },
  action_failed: {
    tone: "error",
    text: "The action failed. Nothing was published.",
  },
};

const statusLabel: Record<ImprovementProposal["status"], string> = {
  draft: "Draft – awaiting review",
  rejected: "Rejected",
  published: "Published",
  rolled_back: "Rolled back",
};
const severityClass = {
  high: "border-red-300 bg-red-50",
  medium: "border-amber-300 bg-amber-50",
  low: "border-line bg-white",
} as const;
const percent = (value: number) => `${Math.round(value * 100)}%`;

export function ImprovementsDashboard({
  site,
  sites,
  notice,
  proposals,
  suggestions,
  windowLabel,
  canManage,
  canApproveHighRisk,
}: {
  site: { id: string; name: string };
  sites: Array<{ id: string; name: string }>;
  notice: string | null;
  proposals: ImprovementProposal[];
  suggestions: Array<{
    schemaId: string;
    schemaName: string;
    bottlenecks: Bottleneck[];
  }>;
  windowLabel: string;
  canManage: boolean;
  canApproveHighRisk: boolean;
}) {
  const message = notice ? notices[notice] : null;
  const bottleneckCount = suggestions.reduce(
    (total, item) => total + item.bottlenecks.length,
    0,
  );
  return (
    <div className="space-y-6">
      <header>
        <p className="text-label text-accent">Human-approved improvement</p>
        <h1 className="display-md mt-2 font-normal">Improvements</h1>
        <p className="text-body mt-3 max-w-2xl">
          AI and analytics only draft changes. Nothing reaches visitors until a
          person reviews the diff, acknowledges every risk and publishes it as a
          new form version that can be rolled back.
        </p>
        {sites.length > 1 ? (
          <nav aria-label="Sites" className="mt-4 flex flex-wrap gap-2">
            {sites.map((item) => (
              <Link
                key={item.id}
                href={`/app/improvements?site=${item.id}`}
                aria-current={item.id === site.id ? "page" : undefined}
                className="focus-ring border-line inline-flex min-h-11 items-center rounded-full border px-4 text-sm aria-[current=page]:font-semibold"
              >
                {item.name}
              </Link>
            ))}
          </nav>
        ) : null}
      </header>

      {message ? (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={`rounded-card border p-4 text-sm ${
            message.tone === "error"
              ? "border-red-300 bg-red-50"
              : "border-emerald-300 bg-emerald-50"
          }`}
        >
          {message.text}
        </p>
      ) : null}

      {canManage ? <PromptForm siteId={site.id} /> : null}

      <Panel>
        <section
          aria-labelledby="bottlenecks-heading"
          className="rounded-card border-line bg-paper space-y-4 border p-6"
        >
          <div>
            <h2 id="bottlenecks-heading" className="display-sm">
              Bottlenecks and suggestions
            </h2>
            <p className="text-caption mt-1">
              From analytics events, {windowLabel} (UTC). A question needs at
              least 30 visitors before a change is suggested.
            </p>
          </div>
          {bottleneckCount ? (
            suggestions.map((group) =>
              group.bottlenecks.length ? (
                <div
                  key={group.schemaId}
                  role="group"
                  aria-label={`Suggestions for ${group.schemaName}`}
                  className="space-y-3"
                >
                  <h3 className="font-semibold">{group.schemaName}</h3>
                  <ul className="space-y-3">
                    {group.bottlenecks.map((item) => (
                      <BottleneckItem
                        key={`${item.kind}-${"fieldKey" in item ? item.fieldKey : item.stage}`}
                        item={item}
                        siteId={site.id}
                        schemaId={group.schemaId}
                        canManage={canManage}
                      />
                    ))}
                  </ul>
                </div>
              ) : null,
            )
          ) : (
            <p className="text-body">
              No bottleneck with enough evidence yet. Suggestions appear when
              published forms collect question events.
            </p>
          )}
        </section>
      </Panel>

      <section aria-labelledby="proposals-heading" className="space-y-4">
        <h2 id="proposals-heading" className="display-sm">
          Proposals
        </h2>
        {proposals.length ? (
          proposals.map((proposal) => (
            <ProposalCard
              key={proposal.id}
              proposal={proposal}
              siteId={site.id}
              canManage={canManage}
              canApproveHighRisk={canApproveHighRisk}
            />
          ))
        ) : (
          <Panel>
            <div className="rounded-card border-line bg-paper border p-6">
              <p className="text-body">
                No proposals yet. Draft a form from a prompt or create a draft
                from a suggestion.
              </p>
            </div>
          </Panel>
        )}
      </section>
    </div>
  );
}

function PromptForm({ siteId }: { siteId: string }) {
  return (
    <Panel>
      <form
        action={generatePromptDraft}
        aria-labelledby="prompt-heading"
        className="rounded-card border-line bg-paper space-y-4 border p-6"
      >
        <h2 id="prompt-heading" className="display-sm">
          Draft a form from a prompt
        </h2>
        <p className="text-caption">
          The AI returns a draft form, qualification rubric and result template.
          Invalid output is discarded; nothing is published.
        </p>
        <input type="hidden" name="siteId" value={siteId} />
        <label className="block text-sm font-semibold">
          What should the form collect?
          <textarea
            name="prompt"
            required
            minLength={10}
            maxLength={2000}
            rows={4}
            className={input}
          />
        </label>
        <label className="block text-sm font-semibold">
          New form name
          <input
            name="schemaName"
            required
            minLength={2}
            maxLength={120}
            className={input}
          />
        </label>
        <button type="submit" className={primary}>
          Generate draft
        </button>
      </form>
    </Panel>
  );
}

function EvidenceLine({ evidence }: { evidence: Bottleneck["evidence"] }) {
  return (
    <p className="text-caption tabular-nums">
      Evidence: {evidence.metric.replaceAll("_", " ")} {percent(evidence.value)}{" "}
      ({evidence.numerator} of {evidence.denominator}), sample{" "}
      {evidence.sampleSize}, window {evidence.window}
    </p>
  );
}

function BottleneckItem({
  item,
  siteId,
  schemaId,
  canManage,
}: {
  item: Bottleneck;
  siteId: string;
  schemaId: string;
  canManage: boolean;
}) {
  return (
    <li className="border-line rounded-lg border bg-white p-4">
      <p className="text-sm font-semibold">
        {item.kind === "funnel"
          ? `Funnel step ${item.stage}`
          : `${item.label} (${item.fieldKey})`}
        {item.kind === "insufficient_sample" ? " – low sample" : ""}
      </p>
      <p className="text-sm">{item.summary}</p>
      <EvidenceLine evidence={item.evidence} />
      {canManage && item.kind === "question" && item.proposedDefinition ? (
        <form action={createSuggestionDraft} className="mt-3">
          <input type="hidden" name="siteId" value={siteId} />
          <input type="hidden" name="schemaId" value={schemaId} />
          <input type="hidden" name="fieldKey" value={item.fieldKey} />
          <button type="submit" className={button}>
            Create draft for {item.fieldKey}
          </button>
        </form>
      ) : null}
    </li>
  );
}

function ProposalCard({
  proposal,
  siteId,
  canManage,
  canApproveHighRisk,
}: {
  proposal: ImprovementProposal;
  siteId: string;
  canManage: boolean;
  canApproveHighRisk: boolean;
}) {
  const headingId = `proposal-${proposal.id}`;
  const captionId = `${headingId}-caption`;
  const drafted = `${proposal.createdAt.slice(0, 19).replace("T", " ")} UTC`;
  // Unique landmark names: titles repeat across drafts of the same form.
  const label = `${proposal.title} (${proposal.schemaName}, ${drafted})`;
  const highRisk = proposal.riskFlags.some((flag) => flag.severity === "high");
  return (
    <Panel>
      <section
        aria-labelledby={`${headingId} ${captionId}`}
        className="rounded-card border-line bg-paper space-y-5 border p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p id={captionId} className="text-caption">
              {proposal.origin === "prompt_to_form"
                ? "Prompt to form"
                : "Analytics suggestion"}{" "}
              · {proposal.schemaName} · drafted by {proposal.generator.provider}
              {proposal.generator.simulated ? " (simulated)" : ""} · {drafted}
            </p>
            <h3 id={headingId} className="display-sm mt-1">
              {proposal.title}
            </h3>
            {proposal.promptText ? (
              <p className="text-body mt-1">“{proposal.promptText}”</p>
            ) : null}
          </div>
          <p className="border-line rounded-full border px-3 py-1 text-sm font-semibold">
            {statusLabel[proposal.status]}
          </p>
        </div>

        <div>
          <h4 className="text-sm font-semibold">Risk flags</h4>
          {proposal.riskFlags.length ? (
            <ul className="mt-2 space-y-2">
              {proposal.riskFlags.map((flag) => (
                <li
                  key={flag.code}
                  className={`rounded-lg border p-3 text-sm ${severityClass[flag.severity]}`}
                >
                  <strong>
                    {flag.severity} · {flag.code}
                  </strong>
                  : {flag.message}
                  {flag.fieldIds?.length
                    ? ` (${flag.fieldIds.join(", ")})`
                    : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">No risk flags.</p>
          )}
        </div>

        <div>
          <h4 className="text-sm font-semibold">
            Quality {proposal.quality.score}/100 –{" "}
            {proposal.quality.passed ? "passed" : "failed"}
          </h4>
          <ul className="mt-2 space-y-1 text-sm">
            {proposal.quality.checks.map((check) => (
              <li key={check.id}>
                {check.status === "pass"
                  ? "Pass"
                  : check.status === "warn"
                    ? "Warning"
                    : "Fail"}
                : {check.message}
              </li>
            ))}
          </ul>
        </div>

        <div
          className="overflow-x-auto"
          role="region"
          aria-label={`${label} diff`}
          tabIndex={0}
        >
          <table className="w-full min-w-[36rem] text-left text-sm">
            <caption className="text-left text-sm font-semibold">
              Diff against the published version
            </caption>
            <thead>
              <tr className="border-line border-b">
                <th scope="col" className="py-2 pr-3">
                  Change
                </th>
                <th scope="col" className="py-2 pr-3">
                  Path
                </th>
                <th scope="col" className="py-2 pr-3">
                  Before
                </th>
                <th scope="col" className="py-2">
                  After
                </th>
              </tr>
            </thead>
            <tbody>
              {proposal.diff.map((entry, index) => (
                <tr
                  key={`${entry.path}-${index}`}
                  className="border-line border-b"
                >
                  <td className="py-2 pr-3">{entry.kind}</td>
                  <td className="py-2 pr-3">
                    <code>{entry.path}</code>
                  </td>
                  <td className="py-2 pr-3 break-all">{entry.before ?? "–"}</td>
                  <td className="py-2 break-all">{entry.after ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {proposal.rubric || proposal.resultTemplate ? (
          <details>
            <summary className="focus-ring inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold">
              Draft rubric and result template
            </summary>
            {proposal.rubric ? (
              <ul className="mt-2 text-sm">
                {proposal.rubric.criteria.map((criterion) => (
                  <li key={criterion.key}>
                    {criterion.key}: weight {criterion.weight}, reads{" "}
                    {criterion.fields.join(", ") || "nothing"}
                  </li>
                ))}
                <li>
                  Qualified at {proposal.rubric.thresholds.qualified}, promising
                  at {proposal.rubric.thresholds.promising}
                </li>
              </ul>
            ) : null}
            {proposal.resultTemplate ? (
              <p className="mt-2 text-sm">
                Result “{proposal.resultTemplate.title}” (
                {proposal.resultTemplate.vertical}) uses{" "}
                {proposal.resultTemplate.inputs
                  .map((item) => item.key)
                  .join(", ")}
                . These stay drafts for review; publishing applies the form.
              </p>
            ) : null}
          </details>
        ) : null}

        {proposal.evidence.length ? (
          <div>
            <h4 className="text-sm font-semibold">Evidence</h4>
            {proposal.evidence.map((item, index) => (
              <EvidenceLine key={index} evidence={item} />
            ))}
          </div>
        ) : null}

        {proposal.decisionNote ? (
          <p className="text-sm">Review note: {proposal.decisionNote}</p>
        ) : null}

        {canManage && proposal.status === "draft" ? (
          highRisk && !canApproveHighRisk ? (
            <p role="note" className="text-sm">
              High-risk change: an owner or admin must publish it.
            </p>
          ) : !proposal.quality.passed ? (
            <p role="note" className="text-sm">
              Failed the quality evaluation, so it cannot be published.
            </p>
          ) : (
            <form
              action={publishProposal}
              aria-label={`Publish ${label}`}
              className="border-line space-y-3 rounded-lg border bg-white p-4"
            >
              <input type="hidden" name="siteId" value={siteId} />
              <input type="hidden" name="proposalId" value={proposal.id} />
              {proposal.riskFlags.length ? (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold">
                    Acknowledge each risk
                  </legend>
                  {proposal.riskFlags.map((flag) => (
                    <label
                      key={flag.code}
                      className="flex min-h-11 items-center gap-3 text-sm"
                    >
                      <input
                        type="checkbox"
                        name="acknowledge"
                        value={flag.code}
                        required
                        className="focus-ring h-5 w-5"
                      />
                      I reviewed {flag.code.replaceAll("_", " ")}
                    </label>
                  ))}
                </fieldset>
              ) : null}
              <label className="block text-sm font-semibold">
                Review note
                <input
                  name="note"
                  required
                  minLength={5}
                  maxLength={500}
                  className={input}
                />
              </label>
              <button type="submit" className={primary}>
                Approve and publish
              </button>
            </form>
          )
        ) : null}
        {canManage && proposal.status === "draft" ? (
          <form action={rejectProposal}>
            <input type="hidden" name="siteId" value={siteId} />
            <input type="hidden" name="proposalId" value={proposal.id} />
            <button type="submit" className={button}>
              Reject draft
            </button>
          </form>
        ) : null}
        {canManage &&
        proposal.status === "published" &&
        proposal.previousPublishedVersionId ? (
          <form
            action={rollbackProposal}
            aria-label={`Roll back ${label}`}
            className="flex flex-wrap items-end gap-3"
          >
            <input type="hidden" name="siteId" value={siteId} />
            <input type="hidden" name="proposalId" value={proposal.id} />
            <label className="block grow text-sm font-semibold">
              Rollback reason
              <input
                name="note"
                required
                minLength={5}
                maxLength={500}
                className={input}
              />
            </label>
            <button type="submit" className={button}>
              Roll back
            </button>
          </form>
        ) : null}
      </section>
    </Panel>
  );
}
