import { describe, expect, it } from "vitest";

import { buildRevenueReport } from "@/lib/revenue/report";
import { parseCrmEvent } from "@/lib/revenue/validation";
import { signedWebhookHeaders } from "@/lib/connectors/runtime/signature";
import { verifyCrmWebhook } from "@/lib/revenue/webhook";
import type { RevenueOpportunity } from "@/lib/revenue/types";

const base: RevenueOpportunity = {
  id: "o1",
  qualificationId: "q1",
  leadId: "l1",
  sessionId: "s1",
  schemaVersionId: "schema-1",
  variantKey: "baseline",
  outcome: "won",
  revenueMinor: 12500,
  currency: "TRY",
  openedAt: "2026-12-01T08:00:00.000Z",
  closedAt: "2026-12-03T08:00:00.000Z",
  syncStatus: "synced",
};

describe("CRM revenue reporting", () => {
  it("keeps currency totals separate and reconciles outcomes", () => {
    const report = buildRevenueReport({
      opportunities: [
        base,
        {
          ...base,
          id: "o2",
          qualificationId: "q2",
          currency: "USD",
          revenueMinor: 5000,
        },
        {
          ...base,
          id: "o3",
          qualificationId: "q3",
          outcome: "lost",
          revenueMinor: null,
          currency: null,
        },
      ],
      syncStates: [
        {
          siteId: "site-a",
          status: "synced",
          lastSuccessAt: "2026-12-03T09:00:00Z",
          receivedCount: 3,
        },
      ],
      siteCount: 1,
    });
    expect(report.revenueByCurrency).toEqual([
      ["TRY", 12500],
      ["USD", 5000],
    ]);
    expect(report.winRate).toBe(2 / 3);
    expect(report.qualifiedLeadCount).toBe(3);
    expect(report.averageSalesCycleMs).toBe(2 * 86_400_000);
  });

  it("shows missing sync as unknown instead of zero", () => {
    const report = buildRevenueReport({
      opportunities: [],
      syncStates: [],
      siteCount: 2,
    });
    expect(report.winRate).toBeNull();
    expect(report.noShowRate).toBeNull();
    expect(report.hasRevenueData).toBe(false);
    expect(report.missingSiteCount).toBe(2);
  });

  it("tracks qualified leads and revenue in one flow", () => {
    const report = buildRevenueReport({
      opportunities: [base],
      qualifiedLeadIds: ["q1", "q-no-crm"],
      syncStates: [],
      siteCount: 1,
    });
    expect(report.qualifiedLeadCount).toBe(2);
    expect(report.qualifiedWithCrmCount).toBe(1);
    expect(report.revenueByCurrency).toEqual([["TRY", 12500]]);
  });

  it("marks a quiet CRM source stale and its site as missing", () => {
    const report = buildRevenueReport({
      opportunities: [],
      syncStates: [
        {
          siteId: "site-a",
          status: "synced",
          lastSuccessAt: "2026-12-01T00:00:00Z",
          receivedCount: 4,
        },
        {
          siteId: "site-b",
          status: "synced",
          lastSuccessAt: "2026-12-05T23:00:00Z",
          receivedCount: 1,
        },
      ],
      siteCount: 2,
      now: new Date("2026-12-06T00:00:00Z"),
    });
    expect(report.missingSiteCount).toBe(1);
    expect(report.unhealthySources).toEqual([
      expect.objectContaining({ siteId: "site-a", status: "stale" }),
    ]);
  });

  it("counts no-show without treating it as won or lost", () => {
    const report = buildRevenueReport({
      opportunities: [
        { ...base, outcome: "no_show", revenueMinor: null, currency: null },
      ],
      syncStates: [],
      siteCount: 0,
    });
    expect(report.noShowCount).toBe(1);
    expect(report.winRate).toBeNull();
    expect(report.noShowRate).toBe(1);
  });
});

describe("CRM ingestion boundary", () => {
  const event = {
    eventId: "a0000000-0000-4000-8000-000000000001",
    organizationId: "a0000000-0000-4000-8000-000000000002",
    siteId: "a0000000-0000-4000-8000-000000000003",
    connectorConfigId: "a0000000-0000-4000-8000-000000000004",
    externalId: "deal-1",
    eventKind: "snapshot",
    outcome: "won",
    revenueMinor: 1000,
    currency: "TRY",
    occurredAt: "2026-12-06T10:00:00.000Z",
  };

  it("validates currency and integer minor units", () => {
    expect(parseCrmEvent(event)).toMatchObject({
      currency: "TRY",
      revenueMinor: 1000,
    });
    expect(() => parseCrmEvent({ ...event, currency: "try" })).toThrow(
      "CRM_EVENT_INVALID",
    );
    expect(() => parseCrmEvent({ ...event, revenueMinor: 10.5 })).toThrow(
      "CRM_EVENT_INVALID",
    );
  });

  it("requires an explicit timezone offset and normalizes to UTC", () => {
    expect(
      parseCrmEvent({ ...event, occurredAt: "2026-12-06T13:00:00+03:00" })
        .occurredAt,
    ).toBe("2026-12-06T10:00:00.000Z");
    expect(() =>
      parseCrmEvent({ ...event, occurredAt: "2026-12-06T13:00:00" }),
    ).toThrow("CRM_EVENT_INVALID");
    expect(() => parseCrmEvent({ ...event, occurredAt: "2026-12-06" })).toThrow(
      "CRM_EVENT_INVALID",
    );
  });

  it("verifies the exact body and bounded timestamp", async () => {
    const secret = "s".repeat(32);
    const body = JSON.stringify(event);
    const now = new Date("2026-12-06T10:00:00.000Z");
    const headers = signedWebhookHeaders(secret, event.eventId, body, now);
    await expect(
      verifyCrmWebhook({
        secret,
        eventId: event.eventId,
        body,
        now,
        timestamp: headers["x-cael-timestamp"],
        signature: headers["x-cael-signature"],
      }),
    ).resolves.toEqual({ ok: true });
    await expect(
      verifyCrmWebhook({
        secret,
        eventId: event.eventId,
        body: `${body} `,
        now,
        timestamp: headers["x-cael-timestamp"],
        signature: headers["x-cael-signature"],
      }),
    ).resolves.toMatchObject({ ok: false, code: "WEBHOOK_SIGNATURE_INVALID" });
  });
});
