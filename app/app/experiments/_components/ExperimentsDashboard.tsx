import { Panel } from "@/components/ui/Panel";
import type { ExperimentAnalysis } from "@/lib/experiments/stats";
import type { Experiment } from "@/lib/experiments/types";
import {
  approveExperimentWinner,
  createExperimentDraft,
  refreshExperimentResults,
  rollbackExperiment,
  setExperimentPaused,
  startExperiment,
} from "../actions";

const percent = (value: number | null) =>
  value === null
    ? "No data"
    : new Intl.NumberFormat("en", {
        style: "percent",
        maximumFractionDigits: 1,
      }).format(value);
const signed = (value: number) =>
  `${value >= 0 ? "+" : ""}${(value * 100).toFixed(1)} pts`;
const money = (minor: number, currency: string) =>
  new Intl.NumberFormat("en", { style: "currency", currency }).format(
    minor / 100,
  );

const statusLabel: Record<Experiment["status"], string> = {
  draft: "Draft",
  running: "Running",
  paused: "Paused – visitors see the current question",
  rolled_back: "Rolled back – visitors see the current question",
  completed: "Winner published",
};
const signalLabel = {
  insufficient_sample: "Not enough data to compare yet",
  no_clear_difference: "No clear difference from control",
  likely_better: "Likely better than control",
  likely_worse: "Likely worse than control",
  directional_only: "Directional only (revenue)",
} as const;

const button =
  "focus-ring min-h-11 rounded-full border border-black px-4 text-sm font-semibold";
const input =
  "focus-ring border-line mt-2 min-h-11 w-full rounded-lg border bg-white px-3";

export function ExperimentsDashboard({
  experiments,
  sites,
  canManage,
  canApprove,
}: {
  experiments: Array<{ experiment: Experiment; analysis: ExperimentAnalysis }>;
  sites: Array<{ id: string; name: string }>;
  canManage: boolean;
  canApprove: boolean;
}) {
  return (
    <div className="space-y-6">
      <header>
        <p className="text-label text-accent">Question-level CRO</p>
        <h1 className="display-md mt-2 font-normal">Experiments</h1>
        <p className="text-body mt-3 max-w-2xl">
          Test one question at a time. Each visitor keeps one variant, results
          count only after exposure, and a winner is published by an owner or
          admin, never automatically.
        </p>
      </header>
      {experiments.length ? (
        experiments.map(({ experiment, analysis }) => (
          <ExperimentCard
            key={experiment.id}
            experiment={experiment}
            analysis={analysis}
            canManage={canManage}
            canApprove={canApprove}
          />
        ))
      ) : (
        <Panel>
          <div className="rounded-card border-line bg-paper border p-6">
            <h2 className="display-sm">No experiments yet</h2>
            <p className="text-body mt-2">
              Create a draft below. Nothing changes for visitors until you start
              it.
            </p>
          </div>
        </Panel>
      )}
      {canManage && sites.length ? <CreateDraftForm sites={sites} /> : null}
    </div>
  );
}

function ExperimentCard({
  experiment,
  analysis,
  canManage,
  canApprove,
}: {
  experiment: Experiment;
  analysis: ExperimentAnalysis;
  canManage: boolean;
  canApprove: boolean;
}) {
  const live =
    experiment.status === "running" || experiment.status === "paused";
  const headingId = `experiment-${experiment.id}`;
  const winner = experiment.variants.find(
    (item) => item.id === experiment.winnerVariantId,
  );
  return (
    <Panel>
      <section
        aria-labelledby={headingId}
        className="rounded-card border-line bg-paper space-y-5 border p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-caption">
              {experiment.key} · version {experiment.version} · question{" "}
              <code>{experiment.targetFieldKey}</code>
            </p>
            <h2 id={headingId} className="display-sm mt-1">
              {experiment.name}
            </h2>
            {experiment.hypothesis ? (
              <p className="text-body mt-1">{experiment.hypothesis}</p>
            ) : null}
          </div>
          <p className="border-line rounded-full border px-3 py-1 text-sm font-semibold">
            {statusLabel[experiment.status]}
          </p>
        </div>
        <p className="text-sm">
          Primary metric:{" "}
          <strong>
            {experiment.primaryMetric === "qualified"
              ? "qualified lead rate"
              : "won revenue"}
          </strong>
          . Secondary: {experiment.secondaryMetrics.join(", ") || "none"}.
          Minimum sample: {experiment.minSamplePerVariant} exposed visitors per
          variant.
        </p>
        {live && !analysis.sampleReady ? (
          <div
            role="status"
            className="rounded-card border border-amber-300 bg-amber-50 p-4 text-sm"
          >
            <strong>Low sample.</strong> {analysis.lowSampleVariants.join(", ")}{" "}
            {analysis.lowSampleVariants.length === 1 ? "is" : "are"} below{" "}
            {experiment.minSamplePerVariant} exposed visitors. Differences are
            not reliable yet and no winner can be published.
          </div>
        ) : null}
        {experiment.status === "draft" ? (
          <ul className="text-sm">
            {experiment.variants.map((variant) => (
              <li key={variant.id}>
                {variant.name} ({variant.weight / 100}%):{" "}
                {variant.isControl
                  ? "current question"
                  : `“${variant.config.label ?? variant.config.helpText ?? variant.config.placeholder ?? ""}”`}
              </li>
            ))}
          </ul>
        ) : (
          <ResultsTable experiment={experiment} analysis={analysis} />
        )}
        {experiment.status !== "draft" ? (
          <p className="text-caption max-w-3xl">
            <strong>Confidence note:</strong> {analysis.confidenceNote}
          </p>
        ) : null}
        {experiment.status === "completed" && winner ? (
          <p className="text-sm">
            Published winner: <strong>{winner.name}</strong>
            {experiment.winnerNote ? ` — ${experiment.winnerNote}` : ""}
          </p>
        ) : null}
        {experiment.status === "rolled_back" && experiment.rollbackReason ? (
          <p className="text-sm">
            Rollback reason: {experiment.rollbackReason}
          </p>
        ) : null}
        {canManage ? (
          <Actions
            experiment={experiment}
            analysis={analysis}
            canApprove={canApprove}
          />
        ) : null}
        {experiment.decisions.length ? (
          <details>
            <summary className="focus-ring inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold">
              Decision history ({experiment.decisions.length})
            </summary>
            <ol className="mt-2 space-y-1 text-sm">
              {experiment.decisions.map((decision) => (
                <li key={`${decision.action}-${decision.createdAt}`}>
                  <time dateTime={decision.createdAt}>
                    {new Date(decision.createdAt).toISOString().slice(0, 16)}Z
                  </time>{" "}
                  {decision.action.replace("_", " ")}
                  {decision.note ? `: ${decision.note}` : ""}
                </li>
              ))}
            </ol>
          </details>
        ) : null}
      </section>
    </Panel>
  );
}

function ResultsTable({
  experiment,
  analysis,
}: {
  experiment: Experiment;
  analysis: ExperimentAnalysis;
}) {
  return (
    <div
      className="overflow-x-auto"
      role="region"
      aria-label={`${experiment.name} results`}
      tabIndex={0}
    >
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="sr-only">
          Results per variant, counted per exposed visitor
        </caption>
        <thead>
          <tr className="border-line border-b">
            <th scope="col" className="py-2 pr-3">
              Variant
            </th>
            <th scope="col" className="py-2 pr-3">
              Exposed
            </th>
            <th scope="col" className="py-2 pr-3">
              Qualified rate
            </th>
            <th scope="col" className="py-2 pr-3">
              Completion
            </th>
            <th scope="col" className="py-2 pr-3">
              Booking
            </th>
            <th scope="col" className="py-2 pr-3">
              Revenue / exposed
            </th>
            <th scope="col" className="py-2">
              Signal vs control
            </th>
          </tr>
        </thead>
        <tbody>
          {experiment.stats.map((row) => {
            const comparison = analysis.comparisons.find(
              (item) => item.variantKey === row.variantKey,
            );
            const revenue = analysis.revenuePerExposed.filter(
              (item) => item.variantKey === row.variantKey,
            );
            return (
              <tr key={row.variantId} className="border-line border-b">
                <th scope="row" className="py-2 pr-3 font-semibold">
                  {row.variantKey}
                  {row.isControl ? " (control)" : ""}
                </th>
                <td className="py-2 pr-3 tabular-nums">{row.exposed}</td>
                <td className="py-2 pr-3 tabular-nums">
                  {percent(row.exposed ? row.qualified / row.exposed : null)}
                </td>
                <td className="py-2 pr-3 tabular-nums">
                  {percent(row.exposed ? row.completion / row.exposed : null)}
                </td>
                <td className="py-2 pr-3 tabular-nums">
                  {percent(row.exposed ? row.booking / row.exposed : null)}
                </td>
                <td className="py-2 pr-3 tabular-nums">
                  {revenue.length
                    ? revenue
                        .map((item) =>
                          money(item.minorPerExposed, item.currency),
                        )
                        .join(" · ")
                    : "No data"}
                </td>
                <td className="py-2">
                  {row.isControl
                    ? "Baseline"
                    : comparison
                      ? `${signalLabel[comparison.signal]}${
                          comparison.difference !== null && comparison.interval
                            ? ` (${signed(comparison.difference)}, interval ${signed(comparison.interval[0])} to ${signed(comparison.interval[1])})`
                            : ""
                        }`
                      : "No data"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Actions({
  experiment,
  analysis,
  canApprove,
}: {
  experiment: Experiment;
  analysis: ExperimentAnalysis;
  canApprove: boolean;
}) {
  const live =
    experiment.status === "running" || experiment.status === "paused";
  if (experiment.status === "draft")
    return (
      <form action={startExperiment}>
        <input type="hidden" name="experimentId" value={experiment.id} />
        <button className={button} type="submit">
          Start experiment
        </button>
      </form>
    );
  if (!live) return null;
  return (
    <div className="border-line space-y-4 border-t pt-4">
      <div className="flex flex-wrap gap-3">
        <form action={setExperimentPaused}>
          <input type="hidden" name="experimentId" value={experiment.id} />
          <input
            type="hidden"
            name="paused"
            value={experiment.status === "running" ? "true" : "false"}
          />
          <button className={button} type="submit">
            {experiment.status === "running"
              ? "Pause experiment"
              : "Resume experiment"}
          </button>
        </form>
        <form action={refreshExperimentResults}>
          <input type="hidden" name="experimentId" value={experiment.id} />
          <button className={button} type="submit">
            Refresh results
          </button>
        </form>
      </div>
      <form
        action={rollbackExperiment}
        className="flex flex-wrap items-end gap-3"
      >
        <input type="hidden" name="experimentId" value={experiment.id} />
        <label className="min-w-64 flex-1">
          <span className="text-label block">Rollback reason</span>
          <input
            className={input}
            name="reason"
            required
            minLength={3}
            maxLength={300}
          />
        </label>
        <button className={button} type="submit">
          Roll back to current question
        </button>
      </form>
      {canApprove ? (
        analysis.sampleReady ? (
          <form
            action={approveExperimentWinner}
            className="grid gap-3 md:grid-cols-2"
            aria-label={`Publish a winner for ${experiment.name}`}
          >
            <input type="hidden" name="experimentId" value={experiment.id} />
            <label>
              <span className="text-label block">Winner to publish</span>
              <select className={input} name="variantId" required>
                {experiment.variants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="text-label block">Decision note</span>
              <input
                className={input}
                name="note"
                required
                minLength={3}
                maxLength={500}
              />
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm md:col-span-2">
              <input type="checkbox" name="acknowledge" required />I read the
              confidence note and accept that this result is an estimate.
            </label>
            <div>
              <button
                className="focus-ring min-h-11 rounded-full bg-black px-5 text-sm font-semibold text-white"
                type="submit"
              >
                Publish winner
              </button>
            </div>
          </form>
        ) : (
          <p className="text-sm">
            Publishing a winner unlocks when every variant reaches{" "}
            {experiment.minSamplePerVariant} exposed visitors.
          </p>
        )
      ) : (
        <p className="text-sm">Only an owner or admin can publish a winner.</p>
      )}
    </div>
  );
}

function CreateDraftForm({
  sites,
}: {
  sites: Array<{ id: string; name: string }>;
}) {
  return (
    <Panel>
      <section
        aria-labelledby="create-experiment-title"
        className="rounded-card border-line bg-paper border p-6"
      >
        <p className="text-label text-accent">New draft</p>
        <h2 id="create-experiment-title" className="display-sm mt-2">
          Test new copy for one question
        </h2>
        <p className="text-body mt-2">
          Control keeps the published question. A started version is frozen;
          changes create a new version.
        </p>
        <form
          action={createExperimentDraft}
          className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3"
        >
          <label>
            <span className="text-label block">Site</span>
            <select className={input} name="siteId" required>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="text-label block">Experiment key</span>
            <input
              className={input}
              name="experimentKey"
              required
              pattern="[a-z][a-z0-9_\-]{1,63}"
            />
          </label>
          <label>
            <span className="text-label block">Name</span>
            <input
              className={input}
              name="name"
              required
              minLength={2}
              maxLength={120}
            />
          </label>
          <label>
            <span className="text-label block">Question key</span>
            <input
              className={input}
              name="targetFieldKey"
              required
              pattern="[a-z][a-z0-9_\-]{0,63}"
            />
          </label>
          <label>
            <span className="text-label block">Primary metric</span>
            <select className={input} name="primaryMetric">
              <option value="qualified">Qualified lead rate</option>
              <option value="revenue">Won revenue</option>
            </select>
          </label>
          <label>
            <span className="text-label block">New question label</span>
            <input
              className={input}
              name="variantLabel"
              required
              maxLength={240}
            />
          </label>
          <label className="md:col-span-2 xl:col-span-3">
            <span className="text-label block">Hypothesis</span>
            <input className={input} name="hypothesis" maxLength={500} />
          </label>
          <div>
            <button className={button} type="submit">
              Create draft
            </button>
          </div>
        </form>
      </section>
    </Panel>
  );
}
