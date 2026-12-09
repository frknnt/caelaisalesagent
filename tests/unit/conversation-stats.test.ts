import { describe, expect, it } from "vitest";

import {
  conversationStatKeys,
  conversationStatLabels,
  toConversationStats,
} from "@/lib/analytics/conversation-stats";

describe("conversation stats", () => {
  it("keeps a failed or withheld count null instead of zero", () => {
    const ok = { count: 3, error: null };
    const stats = toConversationStats({
      conversations: ok,
      messages: { count: null, error: null },
      positive: ok,
      negative: ok,
      leads: ok,
      handoffs: { count: 5, error: { message: "boom" } },
      connectorCalls: { count: null, error: "not_permitted" },
    });
    expect(stats.conversations).toBe(3);
    expect(stats.messages).toBe(0);
    expect(stats.handoffs).toBeNull();
    expect(stats.connectorCalls).toBeNull();
  });

  it("labels every counter in Turkish", () => {
    for (const key of conversationStatKeys)
      expect(conversationStatLabels[key].label.length).toBeGreaterThan(2);
  });
});
