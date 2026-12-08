import { describe, expect, it } from "vitest";

import {
  agentStatus,
  agentTabs,
  openTodos,
  tagRows,
  type HubFacts,
} from "@/lib/workspace/assistant-hub";

const site = "5d240891-825f-4d76-b68b-4c8db5988df8";
const done: HubFacts = {
  siteId: site,
  status: "live",
  approvedSources: 2,
  pendingSources: 0,
  verifiedDomain: true,
  installed: true,
  hasConversations: true,
  platformName: null,
};

describe("agent workspace", () => {
  it("keeps the site in every tab and hides data tools from non-admins", () => {
    const tabs = agentTabs({
      siteId: site,
      hasWizardSetup: true,
      canSeeData: false,
    });
    expect(tabs.map((tab) => tab.label)).toEqual([
      "Genel bakış",
      "Ayarlar",
      "Görünüm",
      "Bilgi",
      "Analiz",
      "Gelen kutusu",
      "Formlar",
      "Test et ve yayınla",
    ]);
    expect(tabs.find((tab) => tab.key === "publish")?.href).toBe(
      `/app/setup?site=${site}&step=launch`,
    );
    expect(
      agentTabs({ siteId: site, hasWizardSetup: false, canSeeData: true }).map(
        (tab) => tab.href,
      ),
    ).toEqual(expect.arrayContaining(["/app/onboarding", "/app/privacy"]));
  });

  it("reads the agent status from its versions and switches", () => {
    const agent = {
      published_version_id: "p",
      draft_version_id: "d",
      emergency_stop: false,
      operation_mode: "automatic",
    };
    expect(agentStatus(null)).toBe("none");
    expect(agentStatus(agent)).toBe("live");
    expect(agentStatus({ ...agent, published_version_id: null })).toBe("draft");
    expect(agentStatus({ ...agent, emergency_stop: true })).toBe("stopped");
    expect(agentStatus({ ...agent, operation_mode: "off" })).toBe("stopped");
  });

  it("lists only open steps, knowledge first", () => {
    expect(openTodos(done)).toEqual([]);
    const todos = openTodos({
      ...done,
      status: "draft",
      approvedSources: 0,
      pendingSources: 3,
      verifiedDomain: false,
      installed: false,
      hasConversations: false,
      platformName: "ikas",
    });
    expect(todos.map((todo) => todo.key)).toEqual([
      "knowledge",
      "test",
      "domain",
      "publish",
      "install",
      "platform",
    ]);
    expect(todos[0]?.detail).toMatch(/3 kaynak onayınızı bekliyor/);
    expect(todos.at(-1)?.title).toBe("ikas bağlantısı planlanıyor");
    for (const todo of todos) expect(todo.href.startsWith("/app/")).toBe(true);
  });

  it("names each count by the record it comes from", () => {
    expect(tagRows.map((row) => row.key)).toEqual([
      "formsSubmitted",
      "uncited",
      "handedOff",
      "negative",
    ]);
  });
});
