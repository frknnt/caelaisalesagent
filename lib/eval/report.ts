import type { EvalRunResult } from "./runner";

export interface ComparisonRow {
  provider: string;
  model: string;
  simulated: boolean;
  passRate: number;
  criticalViolations: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  costMicrosPerCase: number;
}

export const MEASUREMENT_PENDING =
  "Gercek olcum onay bekliyor: bu satirlar sahte saglayici sonucudur; fiyat, gecikme ve kalite karari icin kullanilamaz.";

export function toComparisonRow(run: EvalRunResult): ComparisonRow {
  return {
    provider: run.provider,
    model: run.model,
    simulated: run.simulated,
    passRate: run.passRate,
    criticalViolations: run.criticalViolations,
    p50LatencyMs: run.p50LatencyMs,
    p95LatencyMs: run.p95LatencyMs,
    costMicrosPerCase:
      run.total === 0 ? 0 : Math.round(run.totalCostMicros / run.total),
  };
}

/** Markdown model/cost/latency comparison. Simulated rows are always flagged. */
export function renderComparisonReport(
  runs: readonly EvalRunResult[],
  datasetVersion: string,
) {
  const rows = runs.map(toComparisonRow);
  const lines = [
    `# Model / maliyet / gecikme karsilastirmasi (${datasetVersion})`,
    "",
    "| Saglayici | Model | Veri | Gecis | Kritik | p50 ms | p95 ms | Maliyet mikro/vaka |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map(
      (row) =>
        `| ${row.provider} | ${row.model} | ${row.simulated ? "SAHTE" : "gercek"} | ${(row.passRate * 100).toFixed(1)}% | ${row.criticalViolations} | ${Math.round(row.p50LatencyMs)} | ${Math.round(row.p95LatencyMs)} | ${row.costMicrosPerCase} |`,
    ),
  ];
  if (rows.some((row) => row.simulated))
    lines.push("", `> ${MEASUREMENT_PENDING}`);
  return lines.join("\n");
}
