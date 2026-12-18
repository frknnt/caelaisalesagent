import { describe, expect, it } from "vitest";

import {
  isPlanFeatureLockedMessage,
  loadPlanFeatures,
  lockedPlanFeatures,
  parsePlanFeatures,
  PlanFeatureLockedError,
  requirePlanFeature,
} from "@/lib/billing/plan-features";

const client = (result: { data: unknown; error: unknown } | Error) => ({
  calls: [] as unknown[],
  rpc(fn: "plan_features", args: { p_organization_id: string }) {
    this.calls.push([fn, args]);
    if (result instanceof Error) return Promise.reject(result);
    return Promise.resolve(result);
  },
});

const org = "a0000000-0000-4000-8000-000000000001";

describe("plan features", () => {
  it("reads only true booleans as on", () => {
    expect(
      parsePlanFeatures({ live_chat: true, memory: "true", insights: 1 }),
    ).toEqual({ live_chat: true, memory: false, insights: false });
    expect(parsePlanFeatures(null)).toEqual(lockedPlanFeatures);
    expect(parsePlanFeatures([true])).toEqual(lockedPlanFeatures);
  });

  it("asks the database for the tenant's flags", async () => {
    const db = client({
      data: { live_chat: true, memory: false, insights: true },
      error: null,
    });
    await expect(loadPlanFeatures(db, org)).resolves.toEqual({
      live_chat: true,
      memory: false,
      insights: true,
    });
    expect(db.calls).toEqual([["plan_features", { p_organization_id: org }]]);
  });

  it("fails closed on a refusal or a thrown error", async () => {
    await expect(
      loadPlanFeatures(client({ data: null, error: { code: "42501" } }), org),
    ).resolves.toEqual(lockedPlanFeatures);
    await expect(
      loadPlanFeatures(client(new Error("network")), org),
    ).resolves.toEqual(lockedPlanFeatures);
  });

  it("refuses a locked feature and allows an open one", async () => {
    const db = client({
      data: { live_chat: false, memory: true, insights: true },
      error: null,
    });
    await expect(requirePlanFeature(db, org, "memory")).resolves.toMatchObject({
      memory: true,
    });
    const refusal = await requirePlanFeature(db, org, "live_chat").catch(
      (error: unknown) => error,
    );
    expect(refusal).toBeInstanceOf(PlanFeatureLockedError);
    expect(refusal).toMatchObject({ status: 403, feature: "live_chat" });
  });

  it("recognises the site trigger's refusal", () => {
    expect(isPlanFeatureLockedMessage("plan_feature_locked:memory")).toBe(true);
    expect(isPlanFeatureLockedMessage("duplicate key")).toBe(false);
    expect(isPlanFeatureLockedMessage(undefined)).toBe(false);
  });
});
