import { describe, expect, it } from "vitest";

import {
  buildLogRows,
  filterHref,
  parseLeadFilters,
  parseLogFilters,
} from "@/lib/workspace/conversation-log";

const conversation = (id: string, handedOff = false) => ({
  id,
  created_at: "2026-12-08T10:00:00Z",
  last_message_at: "2026-12-08T10:05:00Z",
  handed_off_at: handedOff ? "2026-12-08T10:04:00Z" : null,
  visitor_message_count: 3,
});

describe("chat logs", () => {
  it("reads filters from the address and falls back on anything unknown", () => {
    expect(parseLogFilters({ days: "7", tag: "negative" })).toEqual({
      days: 7,
      tag: "negative",
    });
    expect(parseLogFilters({ days: "365", tag: "<script>" })).toEqual({
      days: 30,
      tag: null,
    });
    expect(
      parseLeadFilters({ days: "90", band: "qualified", route: "x" }),
    ).toEqual({ days: 90, band: "qualified", route: null });
  });

  it("tags each conversation only from its own records", () => {
    const rows = buildLogRows([conversation("a", true), conversation("b")], {
      uncited: new Set(["a"]),
      negative: new Set(["b"]),
      positive: new Set(),
      qualified: new Set(["b"]),
      openings: new Map([
        ["a", "  Kargo   ne zaman\ngelir? "],
        ["b", "x".repeat(200)],
      ]),
    });
    expect(rows[0]).toMatchObject({
      opening: "Kargo ne zaman gelir?",
      tags: ["handed_off", "uncited"],
      visitorMessages: 3,
    });
    expect(rows[1]?.tags).toEqual(["negative", "qualified"]);
    expect(rows[1]?.opening).toHaveLength(140);
    expect(rows[1]?.opening.endsWith("…")).toBe(true);
  });

  it("builds filter links without empty values", () => {
    expect(
      filterHref("/app/leads", { site: "s", days: 30, band: null, route: "" }),
    ).toBe("/app/leads?site=s&days=30");
    expect(filterHref("/app/leads", {})).toBe("/app/leads");
  });
});
