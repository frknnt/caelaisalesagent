import { describe, expect, it } from "vitest";

import {
  agencyCan,
  assetPathBelongsToScope,
  clientCanDecide,
  mergeBrandTokens,
} from "@/lib/agency-workspace/permissions";

describe("P3.1 agency workspace permissions", () => {
  it("keeps the agency permission matrix least-privileged", () => {
    expect(agencyCan("owner", "connector:manage")).toBe(true);
    expect(agencyCan("operator", "template:clone")).toBe(true);
    expect(agencyCan("operator", "connector:manage")).toBe(false);
    expect(agencyCan("viewer", "brand:manage")).toBe(false);
  });

  it("allows only the client approver to decide", () => {
    expect(clientCanDecide("approver")).toBe(true);
    expect(clientCanDecide("read_only")).toBe(false);
  });

  it("rejects white-label paths from another client or site", () => {
    expect(
      assetPathBelongsToScope("org-a/site-a/logo.svg", "org-a", "site-a"),
    ).toBe(true);
    expect(
      assetPathBelongsToScope("org-b/site-a/logo.svg", "org-a", "site-a"),
    ).toBe(false);
    expect(
      assetPathBelongsToScope("org-a/site-b/logo.svg", "org-a", "site-a"),
    ).toBe(false);
  });

  it("inherits brand tokens agency then client then site", () => {
    expect(
      mergeBrandTokens(
        { accent: "navy", font: "Inter" },
        { accent: "blue" },
        { radius: "8px" },
      ),
    ).toEqual({ accent: "blue", font: "Inter", radius: "8px" });
  });
});
