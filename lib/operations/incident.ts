import { PRODUCTION_SLOS } from "./slo";

export interface IncidentDrill {
  kind: "exercise" | "real";
  detectedAt: string;
  acknowledgedAt: string;
  containedAt: string;
  resolvedAt: string;
  emergencyStopVerified: boolean;
  statusUpdated: boolean;
  supportAuditVerified: boolean;
  rollbackDecision: "rollback" | "roll-forward";
  postmortemOwner: string;
}

function minutes(from: string, to: string) {
  const start = Date.parse(from);
  const end = Date.parse(to);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start)
    throw new Error("INVALID_INCIDENT_TIMELINE");
  return (end - start) / 60_000;
}

export function evaluateIncidentDrill(drill: IncidentDrill) {
  const acknowledgementMinutes = minutes(
    drill.detectedAt,
    drill.acknowledgedAt,
  );
  const containmentMinutes = minutes(drill.detectedAt, drill.containedAt);
  minutes(drill.containedAt, drill.resolvedAt);
  const checks = {
    acknowledgedInTime:
      acknowledgementMinutes <= PRODUCTION_SLOS.alertAcknowledgementMinutes,
    containedInTime: containmentMinutes <= PRODUCTION_SLOS.containmentMinutes,
    emergencyStopVerified: drill.emergencyStopVerified,
    statusUpdated: drill.statusUpdated,
    supportAuditVerified: drill.supportAuditVerified,
    ownerAssigned: drill.postmortemOwner.trim().length >= 3,
  };
  return {
    kind: drill.kind,
    acknowledgementMinutes,
    containmentMinutes,
    checks,
    passed: Object.values(checks).every(Boolean),
  };
}
