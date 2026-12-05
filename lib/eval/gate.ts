import { createHash } from "node:crypto";

import { RUBRIC_VERSION } from "./types";
import type { CalibrationResult } from "./judge";
import type { EvalRunResult } from "./runner";

/** Mirrors the server minimums in `record_release_gate` (the DB is authoritative). */
export const GATE_MINIMUMS = {
  minCases: 30,
  minAcceptanceThreshold: 0.9,
  maxRegressionTolerance: 0.05,
  maxCalibrationLimit: 0.1,
  minRollbackPlanChars: 40,
} as const;

export interface GateConfig {
  acceptanceThreshold: number;
  regressionTolerance: number;
  baselinePassRate: number | null;
  calibrationLimit: number;
  rollbackPlan: string;
}

export interface GateReport {
  passed: boolean;
  failures: string[];
  reportHash: string;
  rubricVersion: string;
  run: Pick<
    EvalRunResult,
    | "provider"
    | "model"
    | "simulated"
    | "datasetVersion"
    | "total"
    | "criticalViolations"
    | "passRate"
  >;
  config: GateConfig;
  calibrationDeviation: number;
}

/** Local mirror of the server decision; the RPC recomputes it independently. */
export function evaluateReleaseGate(
  run: EvalRunResult,
  calibration: CalibrationResult,
  config: GateConfig,
): GateReport {
  const failures: string[] = [];
  if (run.simulated) failures.push("simulated_provider");
  if (run.total < GATE_MINIMUMS.minCases) failures.push("dataset_too_small");
  if (run.stoppedByBudget) failures.push("run_incomplete");
  if (run.criticalViolations !== 0) failures.push("critical_violation");
  if (config.acceptanceThreshold < GATE_MINIMUMS.minAcceptanceThreshold)
    failures.push("threshold_too_low");
  if (run.passRate < config.acceptanceThreshold)
    failures.push("below_acceptance");
  if (config.regressionTolerance > GATE_MINIMUMS.maxRegressionTolerance)
    failures.push("regression_tolerance_too_wide");
  if (
    config.baselinePassRate !== null &&
    run.passRate < config.baselinePassRate - config.regressionTolerance
  )
    failures.push("regression");
  if (
    config.calibrationLimit > GATE_MINIMUMS.maxCalibrationLimit ||
    !calibration.withinLimit ||
    calibration.deviation > config.calibrationLimit
  )
    failures.push("judge_calibration");
  if (config.rollbackPlan.trim().length < GATE_MINIMUMS.minRollbackPlanChars)
    failures.push("rollback_plan_missing");

  const summary = {
    provider: run.provider,
    model: run.model,
    simulated: run.simulated,
    datasetVersion: run.datasetVersion,
    total: run.total,
    criticalViolations: run.criticalViolations,
    passRate: run.passRate,
  };
  const reportHash = createHash("sha256")
    .update(
      JSON.stringify({
        summary,
        config,
        rubric: RUBRIC_VERSION,
        cal: calibration.deviation,
      }),
    )
    .digest("hex");
  return {
    passed: failures.length === 0,
    failures,
    reportHash,
    rubricVersion: RUBRIC_VERSION,
    run: summary,
    config,
    calibrationDeviation: calibration.deviation,
  };
}

/** Argument object for `public.record_release_gate` (see the migration). */
export function toRecordGateArgs(agentId: string, report: GateReport) {
  return {
    p_agent_id: agentId,
    p_dataset_version: report.run.datasetVersion,
    p_rubric_version: report.rubricVersion,
    p_provider: report.run.provider,
    p_model: report.run.model,
    p_simulated: report.run.simulated,
    p_total_cases: report.run.total,
    p_critical_violations: report.run.criticalViolations,
    p_pass_rate: Number(report.run.passRate.toFixed(4)),
    p_acceptance_threshold: report.config.acceptanceThreshold,
    p_baseline_pass_rate: report.config.baselinePassRate,
    p_regression_tolerance: report.config.regressionTolerance,
    p_calibration_deviation: Number(report.calibrationDeviation.toFixed(4)),
    p_calibration_limit: report.config.calibrationLimit,
    p_rollback_plan: report.config.rollbackPlan,
    p_report_hash: report.reportHash,
  };
}
