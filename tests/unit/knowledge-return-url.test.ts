import { describe, expect, it } from "vitest";

import { knowledgeReturnUrl, siteCandidate } from "@/lib/knowledge/return-url";

const siteB = "a0000000-0000-4000-8000-000000000101";

const form = (entries: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
};

describe("knowledge return url", () => {
  it("keeps the tab and site with the outcome", () => {
    expect(
      knowledgeReturnUrl({ tab: "text", site: siteB }, "queued=1&source=x"),
    ).toBe(`/app/knowledge?site=${siteB}&tab=text&queued=1&source=x`);
    expect(knowledgeReturnUrl({ tab: "qa", site: siteB }, "error=BAD")).toBe(
      `/app/knowledge?site=${siteB}&tab=qa&error=BAD`,
    );
  });

  it("drops what was not kept", () => {
    expect(knowledgeReturnUrl({ tab: null, site: null }, "retried=1")).toBe(
      "/app/knowledge?retried=1",
    );
    expect(knowledgeReturnUrl({ tab: "files", site: null }, "")).toBe(
      "/app/knowledge?tab=files",
    );
  });

  it("reads the page's site, else the add form's target site", () => {
    expect(siteCandidate(form({ site: siteB, siteId: "other" }))).toBe(siteB);
    expect(siteCandidate(form({ siteId: siteB.toUpperCase() }))).toBe(siteB);
    expect(siteCandidate(form({ tab: "text" }))).toBeNull();
  });

  it("never passes a value that is not a site id into the url", () => {
    for (const value of [
      "../admin",
      `${siteB}&tab=x`,
      "javascript:alert(1)",
      "",
    ])
      expect(siteCandidate(form({ site: value }))).toBeNull();
  });
});
