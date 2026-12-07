import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/billing/repository", () => ({ loadBillingOverview: vi.fn() }));

import {
  dailyCounts,
  monthWindow,
  percentChange,
} from "@/lib/workspace/overview";

describe("workspace overview month window", () => {
  it("starts the month at Istanbul midnight", () => {
    // 2026-12-01 01:30 in Istanbul is still 30 Nov in UTC.
    const window = monthWindow(new Date("2026-11-30T22:30:00Z"));
    expect(window.start.toISOString()).toBe("2026-11-30T21:00:00.000Z");
    expect(window.previousStart.toISOString()).toBe("2026-10-31T21:00:00.000Z");
    expect(window.elapsedDays).toBe(1);
    expect(window.daysInMonth).toBe(31);
  });

  it("compares with the same elapsed span of last month", () => {
    const window = monthWindow(new Date("2026-12-07T09:00:00Z"));
    const elapsed = window.now.getTime() - window.start.getTime();
    expect(window.previousEnd.getTime() - window.previousStart.getTime()).toBe(
      elapsed,
    );
    expect(window.elapsedDays).toBe(7);
  });

  it("never lets the comparison span run past this month's start", () => {
    // 31 March: February has fewer days than the elapsed span.
    const window = monthWindow(new Date("2026-03-31T18:00:00Z"));
    expect(window.previousEnd.getTime()).toBe(window.start.getTime());
  });
});

describe("percentChange", () => {
  it("rounds the change against the previous value", () => {
    expect(percentChange(112, 100)).toBe(12);
    expect(percentChange(50, 80)).toBe(-38);
  });

  it("has nothing to compare against when the previous value is zero", () => {
    expect(percentChange(5, 0)).toBeNull();
  });
});

describe("dailyCounts", () => {
  it("buckets timestamps by Istanbul day and ignores the rest", () => {
    const window = monthWindow(new Date("2026-12-03T12:00:00Z"));
    const counts = dailyCounts(
      [
        "2026-11-30T21:00:00Z", // 1 Dec 00:00 Istanbul
        "2026-12-01T20:59:59Z", // 1 Dec 23:59 Istanbul
        "2026-12-01T21:00:00Z", // 2 Dec
        "2026-11-30T20:59:59Z", // 30 Nov, outside
        "2026-12-10T00:00:00Z", // future, outside
      ],
      window,
    );
    expect(counts).toEqual([2, 1, 0]);
  });
});
