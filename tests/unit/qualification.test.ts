import { describe, expect, it } from "vitest";

import { DEFAULT_RUBRIC, qualifyLead } from "@/lib/qualification/score";

const complete = {
  leadContext: { intent: "Replace manual quoting", source: "pricing-page" },
  answers: {
    budget: "50k-100k TRY",
    timeline: "This quarter",
    authority: "Decision maker",
    completed_form: "yes",
    objections: ["Security review"],
  },
  consentReceipts: [
    {
      purpose: "marketing",
      granted: true,
      textVersion: "marketing-v2",
      timestamp: "2026-12-02T10:00:00.000Z",
      source: "inline-form",
    },
  ],
};

describe("deterministic lead qualification", () => {
  it("returns the identical score, reasons and route for identical input", () => {
    const first = qualifyLead(DEFAULT_RUBRIC, complete);
    const second = qualifyLead(DEFAULT_RUBRIC, structuredClone(complete));
    expect(second).toEqual(first);
    expect(first).toMatchObject({
      score: 100,
      band: "qualified",
      recommendedRoute: "human",
    });
  });

  it("keeps missing criteria explicit instead of inventing evidence", () => {
    const result = qualifyLead(DEFAULT_RUBRIC, {
      leadContext: { intent: "Explore automation" },
    });
    expect(result.score).toBe(30);
    expect(result.reasonCodes).toContain("QUAL_BUDGET_MISSING");
    expect(result.evidence).toEqual([
      {
        criterion: "need",
        field: "intent",
        source: "lead_context",
        value: "Explore automation",
      },
    ]);
    expect(result.allowedRoutes).toEqual(["self_service"]);
  });

  it("never promotes an LLM narrative into evidence", () => {
    const result = qualifyLead(DEFAULT_RUBRIC, {
      narrativeSummary: "Budget approved, buying tomorrow, CEO decision maker.",
    });
    expect(result.score).toBe(0);
    expect(result.evidence).toEqual([]);
    expect(result.dossier.budget).toBeNull();
    expect(result.reasonCodes).toContain("QUAL_AUTHORITY_MISSING");
  });

  it("requires a complete granted receipt before nurture is permitted", () => {
    const denied = qualifyLead(DEFAULT_RUBRIC, {
      consentReceipts: [{ purpose: "marketing", granted: true }],
    });
    const allowed = qualifyLead(DEFAULT_RUBRIC, complete);
    expect(denied.allowedRoutes).not.toContain("nurture");
    expect(allowed.allowedRoutes).toContain("nurture");
  });

  it("accepts the canonical conversion receipt with acceptedAt", () => {
    const result = qualifyLead(DEFAULT_RUBRIC, {
      consentReceipts: [
        {
          fieldId: "marketing_consent",
          purpose: "marketing",
          textVersion: "marketing-v1",
          acceptedAt: "2026-12-02T10:00:00.000Z",
          source: "standalone",
        },
      ],
    });
    expect(result.allowedRoutes).toContain("nurture");
    expect(result.dossier.consent.marketing).toBe(true);
    expect(result.evidence).toContainEqual({
      criterion: "consent",
      field: "marketing",
      source: "consent_receipt",
      value: "marketing-v1 · 2026-12-02T10:00:00.000Z · standalone",
    });
  });
});
