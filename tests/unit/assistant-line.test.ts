import { existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { pricingPlans } from "@/data/pricing";
import { templatePacks } from "@/lib/onboarding/template-packs";
import {
  assistantLines,
  DEFAULT_LINE,
  freePlanNote,
  isAssistantLine,
  lineDefinitions,
  lineOrDefault,
} from "@/lib/workspace/assistant-line";

const root = path.resolve(__dirname, "../..");

describe("assistant lines", () => {
  it("matches the database check values", () => {
    expect([...assistantLines]).toEqual([
      "universal",
      "ecommerce",
      "hospitality",
    ]);
    expect(isAssistantLine("ecommerce")).toBe(true);
    expect(isAssistantLine("travel")).toBe(false);
    expect(isAssistantLine(null)).toBe(false);
    expect(lineOrDefault(null)).toBe(DEFAULT_LINE);
    expect(lineOrDefault("hospitality")).toBe("hospitality");
  });

  it("takes the free plan note from pricing, not from new copy", () => {
    const build = pricingPlans.find((plan) => plan.id === "build");
    expect(build).toBeDefined();
    expect(freePlanNote).toContain(build!.name);
    expect(freePlanNote).toContain(build!.priceNote);
  });

  it("never marks a store or booking system as available", () => {
    for (const key of ["ecommerce", "hospitality"] as const) {
      const sector = lineDefinitions[key].integrations.filter((item) =>
        ["Mağaza", "Katalog", "Rezervasyon"].includes(item.group),
      );
      expect(sector.length).toBeGreaterThan(0);
      expect(sector.every((item) => item.status === "planned")).toBe(true);
    }
  });

  it("lists only connector kinds the product has as available", () => {
    const available = Object.values(lineDefinitions)
      .flatMap((line) => line.integrations)
      .filter((item) => item.status === "available")
      .map((item) => item.name);
    expect(new Set(available)).toEqual(
      new Set(["Genel CRM bağlantısı", "Takvim ve randevu", "Webhook"]),
    );
  });

  it("tags sector features that do not exist yet as planned", () => {
    const planned = (key: keyof typeof lineDefinitions) =>
      lineDefinitions[key].capabilities
        .filter((item) => item.status === "planned")
        .map((item) => item.label);
    expect(planned("universal")).toEqual([]);
    expect(planned("ecommerce")).toHaveLength(2);
    expect(planned("hospitality")).toHaveLength(1);
  });

  it("links steps only to panel pages that exist", () => {
    for (const line of Object.values(lineDefinitions)) {
      expect(line.steps.length).toBe(3);
      for (const step of line.steps) {
        const page = path.join(
          root,
          "app",
          ...step.href.split("/").filter(Boolean),
          "page.tsx",
        );
        expect(existsSync(page), step.href).toBe(true);
      }
      for (const key of line.templatePacks)
        expect(templatePacks[key]).toBeDefined();
    }
  });
});
