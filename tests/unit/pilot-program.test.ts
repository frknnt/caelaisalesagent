import { describe, expect, it } from "vitest";

import { buildAnalyticsReport } from "@/lib/analytics/report";
import type { AnalyticsEvent } from "@/lib/analytics/types";
import { evaluateIncidentDrill } from "@/lib/pilot/incident-drill";
import {
  buildCohortSummary,
  buildPilotSiteMetrics,
  type PilotSiteRecord,
} from "@/lib/pilot/report";

const uid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
let seq = 0;
const event = (
  type: AnalyticsEvent["type"],
  session: number,
  extra: Partial<AnalyticsEvent> = {},
): AnalyticsEvent =>
  ({
    id: uid(1000 + ++seq),
    organizationId: uid(1),
    siteId: "site-1",
    type,
    sessionId: uid(session),
    surface: "chat",
    occurredAt: `2026-12-01T10:${String(seq % 60).padStart(2, "0")}:00.000Z`,
    ...extra,
  }) as AnalyticsEvent;
const site = (over: Partial<PilotSiteRecord> = {}): PilotSiteRecord => ({
  id: "pilot-1",
  siteId: "site-1",
  vertical: "software_b2b",
  evidenceKind: "real_customer",
  ownerId: "owner",
  status: "live",
  setupStartedAt: "2026-12-01T09:00:00Z",
  setupCompletedAt: "2026-12-01T11:30:00Z",
  baseline: { views: 200, starts: 80, completions: 20, qualified: 5 },
  ...over,
});

describe("pilot site metrics", () => {
  const events = [
    event("view", 1),
    event("view", 2),
    event("view", 3),
    event("view", 4),
    event("booking", 1),
    event("lead", 1, { leadId: uid(901), properties: { qualified: true } }),
    event("lead", 2, { leadId: uid(902), properties: { qualified: true } }),
    event("lead", 3, { leadId: uid(903) }),
  ];
  const duplicate = { ...events[0]! };

  it("reports no data, then an insufficient sample, never a lift", () => {
    expect(
      buildPilotSiteMetrics({
        site: site(),
        events: [],
        flags: [],
        issues: [],
      }),
    ).toMatchObject({
      status: "no_data",
      completionRate: null,
      completionLiftPoints: null,
    });
    const small = buildPilotSiteMetrics({
      site: site(),
      events,
      flags: [],
      issues: [],
    });
    expect(small.status).toBe("insufficient_sample");
    expect(small.completionLiftPoints).toBeNull();
  });

  it("matches a hand count of the raw events and the P3.2 report", () => {
    const metrics = buildPilotSiteMetrics({
      site: site(),
      events: [...events, duplicate],
      flags: [],
      issues: [],
    });
    const base = buildAnalyticsReport([...events, duplicate]);
    expect(metrics.sessions).toBe(4);
    expect(metrics.completedSessions).toBe(3);
    expect(metrics.completionRate).toBe(0.75);
    expect(metrics.leads).toBe(3);
    expect(metrics.qualifiedLeads).toBe(2);
    expect(metrics.bookings).toBe(1);
    expect(metrics.leads).toBe(base.leadCount);
    expect(metrics.sessions).toBe(
      base.funnel.find((f) => f.type === "view")?.count,
    );
    expect(metrics.baselineCompletionRate).toBe(0.1);
  });

  it("ignores other sites' events and counts verdicts only for tracked leads", () => {
    const metrics = buildPilotSiteMetrics({
      site: site(),
      events: [
        ...events,
        event("lead", 9, { siteId: "other", leadId: uid(999) }),
      ],
      flags: [
        {
          pilotSiteId: "pilot-1",
          leadId: uid(903),
          verdict: "spam",
          dossierUsed: false,
        },
        {
          pilotSiteId: "pilot-1",
          leadId: uid(901),
          verdict: "valid",
          dossierUsed: true,
        },
        {
          pilotSiteId: "pilot-1",
          leadId: uid(999),
          verdict: "spam",
          dossierUsed: true,
        },
        {
          pilotSiteId: "pilot-2",
          leadId: uid(902),
          verdict: "spam",
          dossierUsed: true,
        },
      ],
      issues: [
        {
          pilotSiteId: "pilot-1",
          category: "other",
          severity: "low",
          status: "open",
        },
      ],
    });
    expect(metrics.leads).toBe(3);
    expect(metrics.flaggedLeads).toBe(1);
    expect(metrics.falseLeadRate).toBeCloseTo(1 / 3);
    expect(metrics.dossierUsed).toBe(1);
    expect(metrics.dossierUsageRate).toBe(0.5);
    expect(metrics.openIssues).toBe(1);
    expect(metrics.setupMinutes).toBe(150);
  });

  it("states the lift once the sample is ready", () => {
    const many: AnalyticsEvent[] = [];
    for (let s = 1; s <= 100; s++) many.push(event("view", s));
    for (let s = 1; s <= 25; s++)
      many.push(event("lead", s, { leadId: uid(5000 + s) }));
    const metrics = buildPilotSiteMetrics({
      site: site(),
      events: many,
      flags: [],
      issues: [],
    });
    expect(metrics.status).toBe("ready");
    expect(metrics.completionLiftPoints).toBe(15);
  });
});

describe("cohort summary", () => {
  const real = (
    n: number,
    vertical: string,
    over: Partial<PilotSiteRecord> = {},
  ) => site({ id: `p${n}`, siteId: `s${n}`, vertical, ...over });
  const tenReal = [
    "software_b2b",
    "real_estate",
    "education",
    "software_b2b",
    "real_estate",
    "education",
    "software_b2b",
    "real_estate",
    "education",
    "software_b2b",
  ].map((v, i) => real(i, v));
  const yes = (n: number) => ({
    pilotSiteId: `p${n}`,
    interviewedOn: "2026-12-03",
    paidContinuation: "yes",
  });

  it("counts nothing while empty and never counts internal tests as evidence", () => {
    const empty = buildCohortSummary({ sites: [], issues: [], interviews: [] });
    expect(empty.closureReady).toBe(false);
    expect(empty.blockers[0]).toContain("0/10");
    const tests = buildCohortSummary({
      sites: tenReal.map((s) => ({
        ...s,
        evidenceKind: "internal_test" as const,
      })),
      issues: [],
      interviews: [yes(0), yes(1), yes(2), yes(3)],
    });
    expect(tests.realSites).toBe(0);
    expect(tests.testSites).toBe(10);
    expect(tests.paidIntentSites).toBe(0);
    expect(tests.closureReady).toBe(false);
  });

  it("closes only with 10 real sites, 3-4 verticals, 4 paid intents, setup < 4 h and no critical security issue", () => {
    const input = {
      sites: tenReal,
      issues: [],
      interviews: [yes(0), yes(1), yes(2), yes(3)],
    };
    expect(buildCohortSummary(input).closureReady).toBe(true);
    expect(
      buildCohortSummary({ ...input, interviews: input.interviews.slice(0, 3) })
        .closureReady,
    ).toBe(false);
    // the latest interview wins
    expect(
      buildCohortSummary({
        ...input,
        interviews: [
          ...input.interviews,
          {
            pilotSiteId: "p0",
            interviewedOn: "2026-12-10",
            paidContinuation: "no",
          },
        ],
      }).paidIntentSites,
    ).toBe(3);
    const slow = tenReal.map((s, i) =>
      i === 4 ? { ...s, setupCompletedAt: "2026-12-01T13:00:00Z" } : s,
    );
    expect(
      buildCohortSummary({ ...input, sites: slow }).criteria.setupUnderLimit,
    ).toBe(false);
    const unmeasured = tenReal.map((s, i) =>
      i === 4 ? { ...s, setupCompletedAt: null } : s,
    );
    expect(
      buildCohortSummary({ ...input, sites: unmeasured }).closureReady,
    ).toBe(false);
    const oneVertical = tenReal.map((s) => ({ ...s, vertical: "other" }));
    expect(
      buildCohortSummary({ ...input, sites: oneVertical }).cohortComplete,
    ).toBe(false);
    const critical = [
      {
        pilotSiteId: "p3",
        category: "security",
        severity: "critical",
        status: "resolved",
      },
    ];
    expect(
      buildCohortSummary({ ...input, issues: critical }).closureReady,
    ).toBe(false);
  });
});

describe("incident response drill", () => {
  const good = {
    detectedAt: "2026-12-05T10:00:00Z",
    containedAt: "2026-12-05T10:08:00Z",
    modeAfterContainment: "off" as const,
    ownerNotifiedAt: "2026-12-05T10:40:00Z",
    issueRecorded: true,
    retrospectiveWritten: true,
  };
  it("passes a drill inside the runbook limits", () => {
    expect(evaluateIncidentDrill(good)).toEqual({ passed: true, failures: [] });
  });
  it("fails slow, partial or undocumented drills", () => {
    expect(
      evaluateIncidentDrill({ ...good, containedAt: "2026-12-05T10:20:00Z" })
        .failures,
    ).toEqual(["containment_too_slow"]);
    expect(
      evaluateIncidentDrill({
        ...good,
        modeAfterContainment: "shadow",
        ownerNotifiedAt: null,
        issueRecorded: false,
        retrospectiveWritten: false,
      }).failures,
    ).toEqual([
      "agent_still_active",
      "owner_not_notified",
      "issue_not_recorded",
      "retrospective_missing",
    ]);
    expect(
      evaluateIncidentDrill({ ...good, containedAt: null }).failures,
    ).toEqual(["not_contained"]);
  });
});
