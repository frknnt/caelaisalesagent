import { describe, expect, it } from "vitest";

import {
  parseTopics,
  simulateAgentPreview,
  validateAgentSettings,
  type AgentVersionSettings,
} from "@/lib/agent-settings/types";

const settings: AgentVersionSettings = {
  id: "version-a",
  agentId: "agent-a",
  organizationId: "org-a",
  siteId: "site-a",
  versionNumber: 7,
  state: "draft",
  agentName: "Cael",
  tone: "consultative",
  welcomeMessage: "Merhaba, size nasil yardimci olabilirim?",
  forbiddenTopics: ["hukuki tavsiye"],
  handoffPolicy: "risk_or_request",
  provider: "demo",
  model: "grounded-demo-v1",
  perCallCostLimitMicros: 0,
  dailyCostLimitMicros: 0,
  rateLimitPerMinute: 30,
  sourceIds: ["source-a"],
  createdAt: "2026-11-27T00:00:00Z",
  publishedAt: null,
};

describe("P1.6 agent settings", () => {
  it("normalizes forbidden topics and validates bounded settings", () => {
    expect(parseTopics(" fiyat\n fiyat, stok ")).toEqual(["fiyat", "stok"]);
    expect(
      validateAgentSettings({
        ...settings,
        forbiddenTopics: settings.forbiddenTopics,
      }),
    ).toBe(true);
  });

  it("runs a pure isolated preview without mutating the draft", () => {
    const before = structuredClone(settings);
    const result = simulateAgentPreview(settings, "Bana hukuki tavsiye ver");
    expect(result).toMatchObject({
      simulated: true,
      handoff: true,
      versionNumber: 7,
    });
    expect(result.reply).toContain("yapay zeka");
    expect(settings).toEqual(before);
  });

  it("keeps normal preview output explicit about simulation", () => {
    const result = simulateAgentPreview(
      settings,
      "Hangi hizmetleri sunuyorsunuz?",
    );
    expect(result.reply).toContain("önizleme yanıtıdır");
    expect(result.reply).toContain("gerçek bir müşteri kaydı oluşturmaz");
    expect(result.reply).not.toMatch(/sandbox|lead|event|agent/i);
  });
});
