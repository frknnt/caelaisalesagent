import { describe, expect, it } from "vitest";

import { pricingPlans } from "@/data/pricing";
import { BILLING_METRICS } from "@/lib/billing/types";
import { assistantLines } from "@/lib/workspace/assistant-line";
import {
  addOnGroups,
  formatMoney,
  hasPeriodChoice,
  planCards,
  planOffers,
} from "@/lib/workspace/plan-catalog";

describe("plan catalog skeleton", () => {
  it("has no amount until the pricing owner sets one", () => {
    for (const line of assistantLines)
      for (const offer of planOffers[line]) {
        expect(offer.monthly).toBeNull();
        expect(offer.annual).toBeNull();
        expect(offer.trialDays).toBeNull();
      }
    for (const group of addOnGroups)
      for (const item of group.items) expect(item.monthly).toBeNull();
  });

  it("shows each plan's own wording instead of a number", () => {
    const cards = planCards("ecommerce", "monthly");
    expect(cards.map((card) => card.plan.id)).toEqual([
      "build",
      "team",
      "scale",
    ]);
    for (const card of cards) {
      const plan = pricingPlans.find((item) => item.id === card.plan.id)!;
      expect(card.price).toBe(plan.price);
      expect(card.priced).toBe(false);
      expect(card.limits.length).toBeGreaterThan(0);
    }
    expect(hasPeriodChoice(planOffers.ecommerce)).toBe(false);
  });

  it("turns the monthly/annual switch on once both amounts exist", () => {
    const offer = {
      planId: "team",
      monthly: { amount: 1000, currency: "TRY" as const },
      annual: { amount: 10000, currency: "TRY" as const },
      trialDays: null,
    };
    expect(hasPeriodChoice([offer])).toBe(true);
    expect(formatMoney(offer.monthly)).toMatch(/1\.000/);
  });

  it("maps every add-on to a metered billing limit", () => {
    for (const group of addOnGroups)
      for (const item of group.items)
        expect(BILLING_METRICS).toContain(item.metric);
  });
});
