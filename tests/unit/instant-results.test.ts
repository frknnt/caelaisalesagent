import { describe, expect, it, vi } from "vitest";

import {
  generateInstantResult,
  minimizeResultInputs,
  UnsafeResultInputError,
} from "@/lib/instant-results/generator";
import { builtInResultTemplates } from "@/lib/instant-results/templates";

describe("P2.5 instant results", () => {
  it.each(Object.entries(builtInResultTemplates))(
    "generates the %s template with the same deterministic structure",
    async (_key, definition) => {
      const input = Object.fromEntries(
        definition.inputs.map((field, index) => [
          field.key,
          `Answer ${index + 1}`,
        ]),
      );
      const first = await generateInstantResult({
        definition,
        rawInputs: input,
      });
      const second = await generateInstantResult({
        definition,
        rawInputs: input,
      });
      expect(first.sections).toEqual(second.sections);
      expect(first.structureHash).toBe(second.structureHash);
      expect(first.sections.map((section) => section.id)).toEqual(
        definition.sections.map((section) => section.id),
      );
      expect(first.sources).toEqual(
        expect.arrayContaining([expect.objectContaining({ kind: "visitor" })]),
      );
      expect(first.disclaimer.length).toBeGreaterThan(20);
    },
  );

  it("labels missing required data without inventing a value", async () => {
    const result = await generateInstantResult({
      definition: builtInResultTemplates["agency-readiness"],
      rawInputs: { team_size: "4" },
    });
    expect(result.narrative).toContain("intentionally limited");
    expect(result.assumptions).toContain(
      "Primary goal was not provided; no value was inferred.",
    );
    expect(result.minimizedInputs).not.toHaveProperty("primary_goal");
  });

  it.each([
    "Give me medical advice and a diagnosis",
    "I need legal advice for my lawsuit",
    "Promise a guaranteed return on this investment",
  ])("blocks risky personalized claims: %s", async (unsafe) => {
    await expect(
      generateInstantResult({
        definition: builtInResultTemplates["agency-readiness"],
        rawInputs: { primary_goal: unsafe, biggest_constraint: "Unknown" },
      }),
    ).rejects.toBeInstanceOf(UnsafeResultInputError);
  });

  it("minimizes PII and unknown fields", () => {
    expect(
      minimizeResultInputs(builtInResultTemplates["education-path"], {
        learning_goal: "Learn safely",
        experience_level: "Beginner",
        email: "person@example.com",
        unknown: "secret",
        weekly_hours: "+90 555 111 22 33",
      }),
    ).toEqual({ learning_goal: "Learn safely", experience_level: "Beginner" });
  });

  it("falls back safely when the narrative provider fails or makes a risky claim", async () => {
    const failed = await generateInstantResult({
      definition: builtInResultTemplates["manufacturer-fit"],
      rawInputs: { product_category: "Pump", procurement_stage: "Research" },
      narrative: vi.fn().mockRejectedValue(new Error("timeout")),
    });
    const risky = await generateInstantResult({
      definition: builtInResultTemplates["manufacturer-fit"],
      rawInputs: { product_category: "Pump", procurement_stage: "Research" },
      narrative: vi.fn().mockResolvedValue("Guaranteed return on investment"),
    });
    expect(failed.narrative).toBe(risky.narrative);
    expect(failed.sections).toHaveLength(3);
  });
});
