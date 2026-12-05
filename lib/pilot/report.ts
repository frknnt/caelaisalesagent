import type { AnalyticsEvent } from "@/lib/analytics/types";

export const verticals = [
  "real_estate",
  "health_beauty",
  "education",
  "professional_services",
  "software_b2b",
  "automotive",
  "other",
] as const;
export const issueCategories = [
  "agent_quality",
  "knowledge_gap",
  "integration",
  "security",
  "privacy",
  "performance",
  "widget_ux",
  "billing",
  "false_lead",
  "other",
] as const;
export const issueSeverities = ["low", "medium", "high", "critical"] as const;

export const TARGET_SITES = 10;
export const TARGET_PAID_INTENT = 4;
export const SETUP_LIMIT_MINUTES = 240;
export const MIN_SESSIONS = 100;

export type PilotSiteRecord = {
  id: string;
  siteId: string;
  vertical: string;
  evidenceKind: "real_customer" | "internal_test";
  ownerId: string;
  status: string;
  setupStartedAt: string | null;
  setupCompletedAt: string | null;
  baseline: {
    views: number;
    starts: number;
    completions: number;
    qualified: number;
  } | null;
};
export type PilotIssueRecord = {
  pilotSiteId: string;
  category: string;
  severity: string;
  status: string;
};
export type PilotInterviewRecord = {
  pilotSiteId: string;
  interviewedOn: string;
  paidContinuation: string;
};
export type PilotLeadFlagRecord = {
  pilotSiteId: string;
  leadId: string;
  verdict: string;
  dossierUsed: boolean;
};

export type PilotSiteMetrics = {
  pilotSiteId: string;
  status: "no_data" | "insufficient_sample" | "ready";
  sessions: number;
  completedSessions: number;
  completionRate: number | null;
  leads: number;
  qualifiedLeads: number;
  bookings: number;
  flaggedLeads: number;
  falseLeadRate: number | null;
  dossierUsed: number;
  dossierUsageRate: number | null;
  baselineCompletionRate: number | null;
  completionLiftPoints: number | null;
  setupMinutes: number | null;
  openIssues: number;
};

const rate = (n: number, d: number) => (d > 0 ? n / d : null);
const distinct = (values: Iterable<string>) => new Set(values).size;

/**
 * Metrics come only from the raw analytics events (deduplicated by event id)
 * and recorded pilot rows, so every number can be re-derived by hand.
 * completion = distinct sessions with a `lead` event / distinct sessions with
 * a `view` event. A lead is `lead_id ?? session_id`, as in the P3.2 report.
 */
export function buildPilotSiteMetrics(input: {
  site: PilotSiteRecord;
  events: readonly AnalyticsEvent[];
  flags: readonly PilotLeadFlagRecord[];
  issues: readonly PilotIssueRecord[];
}): PilotSiteMetrics {
  const { site } = input;
  const events = [
    ...new Map(
      input.events
        .filter((e) => e.siteId === site.siteId)
        .map((e) => [e.id, e]),
    ).values(),
  ];
  const of = (type: string) => events.filter((e) => e.type === type);
  const sessions = distinct(of("view").map((e) => e.sessionId));
  const leadEvents = of("lead");
  const leadIds = new Set(leadEvents.map((e) => e.leadId ?? e.sessionId));
  const completed = distinct(leadEvents.map((e) => e.sessionId));
  const qualified = new Set(
    leadEvents
      .filter((e) => e.properties?.qualified === true)
      .map((e) => e.leadId ?? e.sessionId),
  );
  const flags = input.flags.filter(
    (f) => f.pilotSiteId === site.id && leadIds.has(f.leadId),
  );
  const flagged = flags.filter((f) => f.verdict !== "valid").length;
  const dossierUsed = flags.filter((f) => f.dossierUsed).length;
  const completionRate = rate(completed, sessions);
  const baselineRate = site.baseline
    ? rate(site.baseline.completions, site.baseline.views)
    : null;
  const setupMinutes =
    site.setupStartedAt && site.setupCompletedAt
      ? Math.round(
          (new Date(site.setupCompletedAt).getTime() -
            new Date(site.setupStartedAt).getTime()) /
            60000,
        )
      : null;
  return {
    pilotSiteId: site.id,
    status:
      events.length === 0
        ? "no_data"
        : sessions >= MIN_SESSIONS
          ? "ready"
          : "insufficient_sample",
    sessions,
    completedSessions: completed,
    completionRate,
    leads: leadIds.size,
    qualifiedLeads: qualified.size,
    bookings: distinct(of("booking").map((e) => e.sessionId)),
    flaggedLeads: flagged,
    falseLeadRate: rate(flagged, leadIds.size),
    dossierUsed,
    dossierUsageRate: rate(dossierUsed, qualified.size),
    baselineCompletionRate: baselineRate,
    // The lift is only stated when both sides have a usable sample.
    completionLiftPoints:
      completionRate !== null &&
      baselineRate !== null &&
      sessions >= MIN_SESSIONS
        ? Math.round((completionRate - baselineRate) * 10000) / 100
        : null,
    setupMinutes,
    openIssues: input.issues.filter(
      (i) => i.pilotSiteId === site.id && i.status !== "resolved",
    ).length,
  };
}

export type CohortSummary = {
  registeredSites: number;
  realSites: number;
  testSites: number;
  verticalCount: number;
  cohortComplete: boolean;
  setupMeasured: number;
  setupWorstMinutes: number | null;
  paidIntentSites: number;
  criticalSecurityIssues: number;
  criteria: {
    paidIntent: boolean;
    setupUnderLimit: boolean;
    noCriticalSecurity: boolean;
  };
  closureReady: boolean;
  blockers: string[];
};

/**
 * Only `real_customer` sites count as pilot evidence; internal tests are
 * listed but never satisfy a criterion. Closure needs 10 real sites in 3-4
 * verticals, a measured setup for every real site, 4+ paid-intent sites
 * (latest interview) and zero critical security issues.
 */
export function buildCohortSummary(input: {
  sites: readonly PilotSiteRecord[];
  issues: readonly PilotIssueRecord[];
  interviews: readonly PilotInterviewRecord[];
}): CohortSummary {
  const real = input.sites.filter((s) => s.evidenceKind === "real_customer");
  const realIds = new Set(real.map((s) => s.id));
  const verticalCount = distinct(real.map((s) => s.vertical));
  const setups = real.flatMap((s) =>
    s.setupStartedAt && s.setupCompletedAt
      ? [
          Math.round(
            (new Date(s.setupCompletedAt).getTime() -
              new Date(s.setupStartedAt).getTime()) /
              60000,
          ),
        ]
      : [],
  );
  const latest = new Map<string, PilotInterviewRecord>();
  for (const i of [...input.interviews].sort((a, b) =>
    a.interviewedOn.localeCompare(b.interviewedOn),
  ))
    if (realIds.has(i.pilotSiteId)) latest.set(i.pilotSiteId, i);
  const paid = [...latest.values()].filter(
    (i) => i.paidContinuation === "yes",
  ).length;
  const critical = input.issues.filter(
    (i) =>
      realIds.has(i.pilotSiteId) &&
      i.category === "security" &&
      i.severity === "critical",
  ).length;
  const cohortComplete =
    real.length >= TARGET_SITES && verticalCount >= 3 && verticalCount <= 4;
  const criteria = {
    paidIntent: paid >= TARGET_PAID_INTENT,
    setupUnderLimit:
      real.length > 0 &&
      setups.length === real.length &&
      Math.max(...setups) < SETUP_LIMIT_MINUTES,
    noCriticalSecurity: critical === 0,
  };
  const blockers: string[] = [];
  if (real.length < TARGET_SITES)
    blockers.push(`${real.length}/${TARGET_SITES} gercek pilot site`);
  else if (!cohortComplete) blockers.push("dikey sayisi 3-4 araliginda degil");
  if (!criteria.paidIntent)
    blockers.push(`${paid}/${TARGET_PAID_INTENT} ucretli devam niyeti`);
  if (!criteria.setupUnderLimit)
    blockers.push(
      `kurulum suresi olculen ${setups.length}/${real.length} site`,
    );
  if (!criteria.noCriticalSecurity) blockers.push("kritik guvenlik olayi var");
  return {
    registeredSites: input.sites.length,
    realSites: real.length,
    testSites: input.sites.length - real.length,
    verticalCount,
    cohortComplete,
    setupMeasured: setups.length,
    setupWorstMinutes: setups.length ? Math.max(...setups) : null,
    paidIntentSites: paid,
    criticalSecurityIssues: critical,
    criteria,
    closureReady:
      cohortComplete &&
      criteria.paidIntent &&
      criteria.setupUnderLimit &&
      criteria.noCriticalSecurity,
    blockers,
  };
}
