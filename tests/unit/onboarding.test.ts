import { describe, expect, it } from "vitest";

import {
  simulateAgentPreview,
  validateAgentSettings,
  type AgentVersionSettings,
} from "@/lib/agent-settings/types";
import { validateSchemaDefinition } from "@/lib/conversion-schema/types";
import { validateResultTemplateDefinition } from "@/lib/instant-results/types";
import {
  canWorkOn,
  completedCount,
  currentStep,
  missingStepMessage,
  normalizeHostname,
  onboardingSteps,
  parseOnboardingStatus,
  validHandoffUrl,
} from "@/lib/onboarding/steps";
import {
  isTemplatePackKey,
  packRuntimeDefaults,
  templatePackKeys,
  templatePacks,
} from "@/lib/onboarding/template-packs";

const statusWith = (done: number) =>
  parseOnboardingStatus(
    Object.fromEntries(onboardingSteps.map((step, i) => [step, i < done])),
  );

describe("template packs", () => {
  it("ships four verticals matching the database allow-list", () => {
    expect(templatePackKeys).toEqual([
      "agency_consulting",
      "b2b_manufacturer",
      "education",
      "b2b_saas",
    ]);
    expect(isTemplatePackKey("retail")).toBe(false);
  });

  it.each(templatePackKeys)("%s passes every existing validator", (key) => {
    const pack = templatePacks[key];
    expect(pack.key).toBe(key);
    expect(validateSchemaDefinition(pack.schema).ok).toBe(true);
    expect(
      validateResultTemplateDefinition(pack.result.definition),
    ).not.toBeNull();
    expect(
      validateAgentSettings({ ...pack.agent, ...packRuntimeDefaults }),
    ).toBe(true);
    expect(pack.knowledge.text.length).toBeGreaterThan(20);
  });

  it.each(templatePackKeys)(
    "%s demo data carries no contact details or prices",
    (key) => {
      const { knowledge, agent } = templatePacks[key];
      const text = `${knowledge.text} ${agent.welcomeMessage}`;
      expect(text).not.toMatch(/@|\+?\d{3}[\s-]?\d{3}[\s-]?\d{2,4}|TL|\$|€/);
    },
  );

  it.each(templatePackKeys)("%s agent discloses it is an AI", (key) => {
    const pack = templatePacks[key];
    expect(pack.agent.welcomeMessage.toLocaleLowerCase("tr")).toContain(
      "yapay zeka",
    );
    const preview = simulateAgentPreview(
      {
        ...pack.agent,
        ...packRuntimeDefaults,
        versionNumber: 1,
      } as unknown as AgentVersionSettings,
      pack.previewPrompt,
    );
    expect(preview.reply).toContain("yapay zeka");
  });

  it("clones are independent copies of the pack", () => {
    const first = structuredClone(templatePacks.education.schema);
    first.title = "Changed";
    expect(templatePacks.education.schema.title).not.toBe("Changed");
  });
});

describe("onboarding steps", () => {
  it("keeps the required order", () => {
    expect(onboardingSteps).toEqual([
      "site",
      "knowledge",
      "agent",
      "schema",
      "result",
      "route",
      "test",
      "publish",
    ]);
  });

  it("treats malformed status as nothing done", () => {
    expect(completedCount(parseOnboardingStatus(null))).toBe(0);
    expect(parseOnboardingStatus({ site: "true" }).site).toBe(false);
  });

  it("never opens a step before the earlier ones are complete", () => {
    const status = statusWith(2);
    expect(currentStep(status)).toBe("agent");
    expect(canWorkOn(status, "agent")).toBe(true);
    expect(canWorkOn(status, "schema")).toBe(false);
    expect(canWorkOn(status, "publish")).toBe(false);
    expect(canWorkOn(statusWith(7), "publish")).toBe(true);
    // A gap (test done but route open) still locks publish.
    expect(canWorkOn({ ...statusWith(7), route: false }, "publish")).toBe(
      false,
    );
  });

  it("explains a missing step from the publish RPC", () => {
    expect(missingStepMessage("test")).toContain("Önizleme testi");
    expect(missingStepMessage("unknown")).toBe(
      "Yayınlamadan önce tüm adımları tamamlayın.",
    );
  });

  it("validates install hostname and https handoff", () => {
    expect(normalizeHostname(" WWW.Example.com. ")).toBe("www.example.com");
    expect(normalizeHostname("https://example.com")).toBeNull();
    expect(validHandoffUrl("https://example.com/iletisim")).toBe(
      "https://example.com/iletisim",
    );
    expect(validHandoffUrl("http://example.com")).toBeNull();
    expect(validHandoffUrl("https://user:pw@example.com")).toBeNull();
  });
});
