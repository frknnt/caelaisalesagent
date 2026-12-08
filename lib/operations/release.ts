export interface ProductionEvidence {
  deploy: { id: string; environment: "production"; verifiedAt: string } | null;
  restore: {
    id: string;
    environment: "production";
    verifiedAt: string;
    dataChecksumVerified: boolean;
  } | null;
  incident: {
    id: string;
    kind: "real" | "exercise";
    verifiedAt: string;
    passed: boolean;
  } | null;
}

const validEvidenceId = (value: string) =>
  /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(value);
const validDate = (value: string) => Number.isFinite(Date.parse(value));

/** Local/simulated evidence is useful for readiness but can never open prod. */
export function evaluateProductionGate(evidence: ProductionEvidence) {
  const checks = {
    productionDeploy: Boolean(
      evidence.deploy &&
      validEvidenceId(evidence.deploy.id) &&
      validDate(evidence.deploy.verifiedAt),
    ),
    productionRestore: Boolean(
      evidence.restore &&
      validEvidenceId(evidence.restore.id) &&
      validDate(evidence.restore.verifiedAt) &&
      evidence.restore.dataChecksumVerified,
    ),
    incidentExercise: Boolean(
      evidence.incident &&
      validEvidenceId(evidence.incident.id) &&
      validDate(evidence.incident.verifiedAt) &&
      evidence.incident.kind === "exercise" &&
      evidence.incident.passed,
    ),
  };
  return { checks, passed: Object.values(checks).every(Boolean) };
}
