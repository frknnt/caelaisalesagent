import { describe, expect, it } from "vitest";

import { readOperationsConfig } from "@/lib/operations/config";
import { evaluateIncidentDrill } from "@/lib/operations/incident";
import { inspectZeroDowntimeMigration } from "@/lib/operations/migration-safety";
import { evaluateProductionGate } from "@/lib/operations/release";
import { evaluateSlo } from "@/lib/operations/slo";

const refs = {
  CAEL_STAGING_PROJECT_REF: "staging1234",
  CAEL_PRODUCTION_PROJECT_REF: "production1234",
};

describe("production environment isolation", () => {
  it("accepts separate HTTPS staging and production projects", () => {
    expect(
      readOperationsConfig({
        ...refs,
        CAEL_DEPLOYMENT_ENV: "production",
        CAEL_SUPABASE_PROJECT_REF: "production1234",
        APP_BASE_URL: "https://app.cael.example",
        NEXT_PUBLIC_SUPABASE_URL: "https://production1234.supabase.co",
        CAEL_STATUS_PAGE_URL: "https://status.cael.example",
        CAEL_ALERT_WEBHOOK_URL: "configured-secret-reference",
      }),
    ).toMatchObject({ ok: true, value: { environment: "production" } });
  });

  it("fails closed for shared projects, wrong refs, HTTP or missing alerting", () => {
    const result = readOperationsConfig({
      CAEL_DEPLOYMENT_ENV: "production",
      CAEL_SUPABASE_PROJECT_REF: "staging1234",
      CAEL_STAGING_PROJECT_REF: "sameproject1",
      CAEL_PRODUCTION_PROJECT_REF: "sameproject1",
      APP_BASE_URL: "http://app.cael.example",
      NEXT_PUBLIC_SUPABASE_URL: "https://sameproject1.supabase.co",
      CAEL_STATUS_PAGE_URL: "http://status.cael.example",
    });
    expect(result).toMatchObject({
      ok: false,
      code: "OPERATIONS_CONFIG_INVALID",
    });
    if (!result.ok)
      expect(result.fields).toEqual(
        expect.arrayContaining([
          "APP_BASE_URL",
          "CAEL_ALERT_WEBHOOK_URL",
          "CAEL_PRODUCTION_PROJECT_REF",
          "CAEL_STAGING_PROJECT_REF",
          "CAEL_SUPABASE_PROJECT_REF",
          "CAEL_STATUS_PAGE_URL",
        ]),
      );
  });
});

describe("SLO and incident response", () => {
  it("alerts on availability and p95 breaches", () => {
    expect(
      evaluateSlo({
        totalRequests: 1_000,
        successfulRequests: 998,
        widgetLatencyMs: [100, 200, 2_100],
      }).breached,
    ).toEqual(["availability", "widget_latency"]);
  });

  it("passes a timed, fully audited incident exercise", () => {
    expect(
      evaluateIncidentDrill({
        kind: "exercise",
        detectedAt: "2026-12-05T08:00:00Z",
        acknowledgedAt: "2026-12-05T08:05:00Z",
        containedAt: "2026-12-05T08:20:00Z",
        resolvedAt: "2026-12-05T08:45:00Z",
        emergencyStopVerified: true,
        statusUpdated: true,
        supportAuditVerified: true,
        rollbackDecision: "roll-forward",
        postmortemOwner: "ops-oncall",
      }),
    ).toMatchObject({ passed: true, containmentMinutes: 20 });
  });
});

describe("migration and production gates", () => {
  it("allows expand/contract-safe SQL and rejects blocking/destructive SQL", () => {
    expect(
      inspectZeroDowntimeMigration(
        "create index concurrently if not exists idx_events_created on public.analytics_events(created_at);",
      ),
    ).toEqual({ safe: true, findings: [] });
    expect(
      inspectZeroDowntimeMigration(
        "alter table public.sites add column state text default 'active';\ndrop table public.audit_events;",
      ),
    ).toMatchObject({
      safe: false,
      findings: [
        { rule: "no-immediate-column-default", line: 1 },
        { rule: "no-drop-table", line: 2 },
      ],
    });
  });

  it("never treats local or simulated evidence as production completion", () => {
    expect(
      evaluateProductionGate({
        deploy: null,
        restore: null,
        incident: {
          id: "local-drill-20261205",
          kind: "exercise",
          verifiedAt: "2026-12-05T08:45:00Z",
          passed: true,
        },
      }),
    ).toEqual({
      checks: {
        productionDeploy: false,
        productionRestore: false,
        incidentExercise: true,
      },
      passed: false,
    });
  });
});
