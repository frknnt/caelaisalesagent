import { beforeEach, describe, expect, it, vi } from "vitest";

import { experimentBucket, pickVariant } from "@/lib/experiments/assignment";
import {
  applyQuestionVariant,
  parseQuestionVariantConfig,
} from "@/lib/experiments/question-variant";
import {
  analyzeExperiment,
  compareProportions,
  normalCdf,
} from "@/lib/experiments/stats";
import type { VariantStats } from "@/lib/experiments/types";
import { handleExperimentAssignments } from "@/lib/experiments/widget";
import { createMemoryLogger } from "@/lib/testing/memory-sinks";
import {
  createFakeWidgetStore,
  fixtureSite,
} from "@/lib/testing/fake-widget-store";
import { parseTokenKeys, type WidgetConfig } from "@/lib/widget/config";
import { issueWidgetToken } from "@/lib/widget/tokens";

const variants = [
  { key: "short", isControl: false, weight: 5000 },
  { key: "control", isControl: true, weight: 5000 },
];

describe("P5.2 sticky assignment", () => {
  it("matches the database bucket for the shared test vector", () => {
    // Same vector is asserted in supabase/tests/database/experiment_engine_test.sql.
    expect(
      experimentBucket(
        "0123456789abcdef0123456789abcdef",
        "session",
        "e5200000-0000-4000-8000-000000000001",
      ),
    ).toBe(3789);
  });

  it("gives one subject the same variant every time and orders control first", () => {
    const salt = "0123456789abcdef0123456789abcdef";
    const first = pickVariant(
      experimentBucket(salt, "visitor", "v-1"),
      variants,
    );
    for (let i = 0; i < 10; i += 1)
      expect(
        pickVariant(experimentBucket(salt, "visitor", "v-1"), variants),
      ).toBe(first);
    expect(pickVariant(0, variants).key).toBe("control");
    expect(pickVariant(4999, variants).key).toBe("control");
    expect(pickVariant(5000, variants).key).toBe("short");
  });

  it("splits traffic close to the configured weights", () => {
    const counts = { control: 0, short: 0 };
    for (let i = 0; i < 4000; i += 1)
      counts[
        pickVariant(
          experimentBucket(
            "fedcba9876543210fedcba9876543210",
            "session",
            `s-${i}`,
          ),
          variants,
        ).key as "control" | "short"
      ] += 1;
    expect(counts.control).toBeGreaterThan(1800);
    expect(counts.short).toBeGreaterThan(1800);
  });

  it("rejects weights that do not cover every bucket", () => {
    expect(() =>
      pickVariant(9999, [{ key: "control", isControl: true, weight: 5000 }]),
    ).toThrow("EXPERIMENT_WEIGHTS_INVALID");
  });
});

const stat = (
  key: string,
  exposed: number,
  qualified: number,
  extra: Partial<VariantStats> = {},
): VariantStats => ({
  variantId: `id-${key}`,
  variantKey: key,
  isControl: key === "control",
  assigned: exposed,
  exposed,
  qualified,
  completion: 0,
  booking: 0,
  revenue: {},
  ...extra,
});

describe("P5.2 results without false certainty", () => {
  it("normal CDF is accurate enough for two-sided tests", () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.959964)).toBeCloseTo(0.975, 4);
  });

  it("warns on low sample and never compares", () => {
    const analysis = analyzeExperiment({
      primaryMetric: "qualified",
      minSamplePerVariant: 100,
      stats: [stat("control", 40, 30), stat("short", 99, 10)],
    });
    expect(analysis.sampleReady).toBe(false);
    expect(analysis.lowSampleVariants).toEqual(["control", "short"]);
    expect(analysis.comparisons[0]!.signal).toBe("insufficient_sample");
    expect(analysis.comparisons[0]!.pValue).toBeNull();
    expect(analysis.confidenceNote).toContain("kazanan yayınlanamaz");
  });

  it("needs enough conversions even when exposures pass the guard", () => {
    const analysis = analyzeExperiment({
      primaryMetric: "qualified",
      minSamplePerVariant: 100,
      stats: [stat("control", 500, 2), stat("short", 500, 4)],
    });
    expect(analysis.sampleReady).toBe(true);
    expect(analysis.comparisons[0]!.signal).toBe("insufficient_sample");
  });

  it("reports a likely difference with interval and an explicit estimate note", () => {
    const analysis = analyzeExperiment({
      primaryMetric: "qualified",
      minSamplePerVariant: 100,
      stats: [stat("control", 1000, 100), stat("short", 1000, 150)],
    });
    const comparison = analysis.comparisons[0]!;
    expect(comparison.signal).toBe("likely_better");
    expect(comparison.difference).toBeCloseTo(0.05, 6);
    expect(comparison.interval![0]).toBeGreaterThan(0);
    expect(comparison.pValue!).toBeLessThan(0.05);
    expect(analysis.confidenceNote).toMatch(/tahmindir, kesinlik değildir/);
    expect(analysis.confidenceNote).not.toMatch(
      /proven|guaranteed|certain to/i,
    );
  });

  it("calls small differences no clear difference", () => {
    const analysis = analyzeExperiment({
      primaryMetric: "qualified",
      minSamplePerVariant: 100,
      stats: [stat("control", 300, 30), stat("short", 300, 33)],
    });
    expect(analysis.comparisons[0]!.signal).toBe("no_clear_difference");
  });

  it("detects a worse treatment and adjusts alpha for several treatments", () => {
    const analysis = analyzeExperiment({
      primaryMetric: "qualified",
      minSamplePerVariant: 100,
      stats: [
        stat("control", 1000, 200),
        stat("long", 1000, 120),
        stat("short", 1000, 205),
      ],
    });
    expect(analysis.alpha).toBeCloseTo(0.025, 6);
    expect(analysis.comparisons.map((item) => item.signal)).toEqual([
      "likely_worse",
      "no_clear_difference",
    ]);
  });

  it("keeps revenue per currency and directional only", () => {
    const analysis = analyzeExperiment({
      primaryMetric: "revenue",
      minSamplePerVariant: 100,
      stats: [
        stat("control", 200, 0, { revenue: { TRY: 200000, USD: 1000 } }),
        stat("short", 200, 0, { revenue: { TRY: 400000 } }),
      ],
    });
    expect(analysis.comparisons[0]!.signal).toBe("directional_only");
    expect(analysis.revenuePerExposed).toEqual([
      { variantKey: "control", currency: "TRY", minorPerExposed: 1000 },
      { variantKey: "control", currency: "USD", minorPerExposed: 5 },
      { variantKey: "short", currency: "TRY", minorPerExposed: 2000 },
    ]);
    expect(analysis.confidenceNote).toMatch(/yön göstergesi/);
  });

  it("returns p=1 when both arms have identical zero variance", () => {
    expect(
      compareProportions(
        { successes: 0, trials: 100 },
        { successes: 0, trials: 100 },
      ).pValue,
    ).toBe(1);
  });
});

describe("P5.2 question variants", () => {
  it("accepts only question copy keys", () => {
    expect(parseQuestionVariantConfig({ label: " Budget? " })).toEqual({
      label: "Budget?",
    });
    expect(parseQuestionVariantConfig({ html: "<b>" })).toBeNull();
    expect(parseQuestionVariantConfig({ label: "" })).toBeNull();
    expect(parseQuestionVariantConfig({ label: 3 })).toBeNull();
    expect(parseQuestionVariantConfig(["label"])).toBeNull();
  });

  it("changes only the target question", () => {
    const fields = [
      { key: "budget", label: "Budget", required: true },
      { key: "email", label: "E-mail", required: true },
    ];
    const result = applyQuestionVariant(fields, "budget", {
      label: "What budget do you have in mind?",
    });
    expect(result[0]).toEqual({
      key: "budget",
      label: "What budget do you have in mind?",
      required: true,
    });
    expect(result[1]).toBe(fields[1]);
  });
});

const app = "https://app.cael.example";
const shop = "https://shop-a.example";
const keys = parseTokenKeys(`k1:${Buffer.alloc(32, 3).toString("base64url")}`);
if (!keys) throw new Error("fixture");
const config: WidgetConfig = {
  appOrigin: app,
  keys,
  clientIpHeader: "x-real-ip",
  allowLoopbackOrigins: false,
};

describe("P5.2 widget serving", () => {
  const clock = new Date("2026-12-06T10:00:00Z");
  let widget: ReturnType<typeof createFakeWidgetStore>;
  let token: string;
  let sessionId: string;

  beforeEach(async () => {
    widget = createFakeWidgetStore({ now: () => clock });
    const created = await widget.store.createSession({
      siteKeyId: fixtureSite.siteKeyId,
      hostname: "shop-a.example",
      origin: shop,
      bootstrapId: crypto.randomUUID(),
      clientHash: null,
      ttlSeconds: 1800,
    });
    if (created.outcome !== "allowed") throw new Error("fixture");
    sessionId = created.sessionId;
    token = issueWidgetToken(
      config,
      "session",
      { siteKeyId: fixtureSite.siteKeyId, origin: shop, id: sessionId },
      clock,
    );
  });

  const call = (body: unknown, bearer = token) =>
    new Request(`${app}/api/widget/v1/experiments`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${bearer}`,
        origin: app,
        "content-type": "application/json",
        "sec-fetch-site": "same-origin",
        "sec-fetch-mode": "cors",
        "sec-fetch-dest": "empty",
      },
      body: JSON.stringify(body),
    });
  const deps = (serve = vi.fn().mockResolvedValue([])) => ({
    config: { ok: true as const, value: config },
    store: widget.store,
    logger: createMemoryLogger().logger,
    now: () => clock,
    serve,
  });

  it("serves variants for the verified session only", async () => {
    const serve = vi.fn().mockResolvedValue([
      {
        experimentId: "e1",
        targetFieldKey: "budget",
        variantKey: "short",
        config: { label: "Budget?" },
        reason: "assigned",
      },
    ]);
    const response = await handleExperimentAssignments(
      call({ fieldKeys: ["budget", "budget"] }),
      deps(serve),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      variants: [
        {
          fieldKey: "budget",
          variantKey: "short",
          config: { label: "Budget?" },
        },
      ],
    });
    expect(serve).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId, fieldKeys: ["budget"] }),
    );
  });

  it("does not let the caller pick a variant or send bad keys", async () => {
    const serve = vi.fn();
    for (const body of [
      { fieldKeys: ["budget"], variantKey: "short" },
      { fieldKeys: [] },
      { fieldKeys: ["Budget!"] },
      { fieldKeys: Array.from({ length: 21 }, (_, i) => `f${i}`) },
    ]) {
      const response = await handleExperimentAssignments(
        call(body),
        deps(serve),
      );
      expect(response.status).toBe(400);
    }
    expect(serve).not.toHaveBeenCalled();
  });

  it("rejects a missing session token", async () => {
    const response = await handleExperimentAssignments(
      call({ fieldKeys: ["budget"] }, "invalid"),
      deps(),
    );
    expect(response.status).toBe(401);
  });

  it("falls back to the published question when serving fails", async () => {
    const response = await handleExperimentAssignments(
      call({ fieldKeys: ["budget"] }),
      deps(vi.fn().mockRejectedValue(new Error("db down"))),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ variants: [], fallback: true });
  });
});
