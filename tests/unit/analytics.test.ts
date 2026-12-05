import { describe, expect, it, vi } from "vitest";

import { parseAnalyticsDateRange } from "@/lib/analytics/date-range";
import { buildAnalyticsReport, reportToCsv } from "@/lib/analytics/report";
import type {
  AnalyticsEvent,
  AnalyticsEventInput,
} from "@/lib/analytics/types";
import { parseAnalyticsEvent } from "@/lib/analytics/validation";
import { AnalyticsQueue } from "@/widget/analytics-queue";

const now = new Date("2026-12-04T12:00:00.000Z");
const sessionId = "a0000000-0000-4000-8000-000000000901";
const base: AnalyticsEventInput = {
  id: "a0000000-0000-4000-8000-000000000801",
  type: "view",
  sessionId,
  surface: "page",
  campaign: "winter-demo",
  occurredAt: "2026-12-04T10:00:00.000Z",
};
const event = (
  id: string,
  type: AnalyticsEvent["type"],
  offset: number,
  extra: Partial<AnalyticsEvent> = {},
): AnalyticsEvent => ({
  ...base,
  id,
  type,
  occurredAt: new Date(Date.parse(base.occurredAt) + offset).toISOString(),
  organizationId: "a0000000-0000-4000-8000-000000000001",
  siteId: "a0000000-0000-4000-8000-000000000101",
  ...extra,
});

describe("P3.2 analytics contract", () => {
  it("accepts only the taxonomy and PII-free allowlisted properties", () => {
    expect(
      parseAnalyticsEvent(
        { ...base, properties: { source: "pricing", duration_ms: 120 } },
        now,
      )?.type,
    ).toBe("view");
    expect(
      parseAnalyticsEvent(
        { ...base, properties: { email: "visitor@example.test" } },
        now,
      ),
    ).toBeNull();
    expect(
      parseAnalyticsEvent(
        { ...base, properties: { source: "visitor@example.test" } },
        now,
      ),
    ).toBeNull();
    expect(parseAnalyticsEvent({ ...base, type: "purchase" }, now)).toBeNull();
  });

  it("derives funnel, drop-off, qualified rate and speed from the raw ledger", () => {
    const rows = [
      event(base.id, "view", 0),
      event("a0000000-0000-4000-8000-000000000802", "open", 1000),
      event("a0000000-0000-4000-8000-000000000803", "field", 2000, {
        fieldKey: "budget",
        properties: { outcome: "viewed" },
      }),
      event("a0000000-0000-4000-8000-000000000804", "lead", 3000, {
        leadId: "a0000000-0000-4000-8000-000000000701",
        properties: { qualified: true },
      }),
      event("a0000000-0000-4000-8000-000000000805", "route", 8000),
      event(base.id, "view", 0),
    ];
    const report = buildAnalyticsReport(rows);
    expect(report.rawEventCount).toBe(5);
    expect(report.qualifiedRate).toBe(1);
    expect(report.speedToLeadMs).toBe(5000);
    expect(report.questionDropOff).toEqual([
      { fieldKey: "budget", viewed: 1, completed: 0, dropOffRate: 1 },
    ]);
    expect(report.funnel.find((row) => row.type === "view")?.count).toBe(1);
    expect(reportToCsv(report).split("\r\n")).toHaveLength(6);
  });

  it("uses IANA timezone month boundaries and rejects invalid zones", () => {
    const istanbul = parseAnalyticsDateRange(
      { month: "2026-12", timezone: "Europe/Istanbul" },
      now,
    );
    expect(istanbul.from.toISOString()).toBe("2026-11-30T21:00:00.000Z");
    expect(istanbul.to.toISOString()).toBe("2026-12-31T21:00:00.000Z");
    expect(() =>
      parseAnalyticsDateRange({ timezone: "Mars/Olympus" }, now),
    ).toThrow("INVALID_TIMEZONE");
  });

  it("keeps stable ids offline, retries safely and clears only after acceptance", async () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
      removeItem: (key: string) => void values.delete(key),
    };
    const queue = new AnalyticsQueue(storage);
    queue.enqueue(base);
    queue.enqueue(base);
    expect(queue.read()).toEqual([base]);
    expect(
      await queue.flush(vi.fn().mockRejectedValue(new Error("blocked"))),
    ).toBe(false);
    expect(queue.read()).toEqual([base]);
    const send = vi.fn().mockResolvedValue(true);
    expect(await queue.flush(send)).toBe(true);
    expect(send).toHaveBeenCalledWith([base]);
    expect(queue.read()).toEqual([]);
  });
});
