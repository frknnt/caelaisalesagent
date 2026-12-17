import { describe, expect, it } from "vitest";

import { assistantSlots } from "@/lib/workspace/assistant-list";

describe("assistantSlots", () => {
  it("uses the tighter of the site and agent limits", () => {
    expect(
      assistantSlots([
        { metric: "agent", used: 1, limit: 3 },
        { metric: "site", used: 1, limit: 2 },
        { metric: "message", used: 10, limit: 100 },
      ]),
    ).toEqual({ limit: 2, remaining: 1, reached: false });
  });

  it("is reached when either meter is full", () => {
    expect(
      assistantSlots([
        { metric: "agent", used: 1, limit: 1 },
        { metric: "site", used: 1, limit: 5 },
      ]),
    ).toEqual({ limit: 1, remaining: 0, reached: true });
  });

  it("never reports negative room when usage is over the limit", () => {
    expect(
      assistantSlots([{ metric: "site", used: 4, limit: 2 }]).remaining,
    ).toBe(0);
  });

  it("ignores the message meter; a full message quota does not block", () => {
    expect(
      assistantSlots([
        { metric: "agent", used: 0, limit: null },
        { metric: "site", used: 0, limit: null },
        { metric: "message", used: 100, limit: 100 },
      ]),
    ).toEqual({ limit: null, remaining: null, reached: false });
  });

  it("claims nothing without billing data", () => {
    expect(assistantSlots(null)).toEqual({
      limit: null,
      remaining: null,
      reached: false,
    });
  });
});
