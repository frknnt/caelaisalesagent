export const CONTAIN_LIMIT_MINUTES = 15;
export const NOTIFY_LIMIT_MINUTES = 60;

export type IncidentDrillRecord = {
  detectedAt: string;
  /** When the agent was switched to `off` with reason `incident`. */
  containedAt: string | null;
  modeAfterContainment: "off" | "shadow" | "automatic" | null;
  /** When the affected site owner was told. */
  ownerNotifiedAt: string | null;
  /** Critical `security` pilot issue opened with an owner. */
  issueRecorded: boolean;
  /** Retrospective written (cause, evidence, fix, follow-ups). */
  retrospectiveWritten: boolean;
};

const minutes = (from: string, to: string) =>
  (new Date(to).getTime() - new Date(from).getTime()) / 60000;

/** Pass/fail of a tabletop or live drill against the P4.3 runbook limits. */
export function evaluateIncidentDrill(drill: IncidentDrillRecord) {
  const failures: string[] = [];
  if (!drill.containedAt) failures.push("not_contained");
  else {
    if (minutes(drill.detectedAt, drill.containedAt) > CONTAIN_LIMIT_MINUTES)
      failures.push("containment_too_slow");
    if (drill.modeAfterContainment !== "off")
      failures.push("agent_still_active");
  }
  if (!drill.ownerNotifiedAt) failures.push("owner_not_notified");
  else if (
    minutes(drill.detectedAt, drill.ownerNotifiedAt) > NOTIFY_LIMIT_MINUTES
  )
    failures.push("notification_too_slow");
  if (!drill.issueRecorded) failures.push("issue_not_recorded");
  if (!drill.retrospectiveWritten) failures.push("retrospective_missing");
  return { passed: failures.length === 0, failures };
}
