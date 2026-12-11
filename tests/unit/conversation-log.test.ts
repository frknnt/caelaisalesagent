import { describe, expect, it } from "vitest";

import {
  buildLogRows,
  filterHref,
  parseLeadFilters,
  parseLogFilters,
  parseLogSearch,
  likePattern,
  shortId,
  visitorLabel,
  durationLabel,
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

describe("chat log search and labels", () => {
  it("reads search, assignee and a valid date range", () => {
    expect(
      parseLogSearch({
        q: "  kargo   ücreti ",
        assignee: "unassigned",
        from: "2026-12-01",
        to: "2026-12-09",
      }),
    ).toEqual({
      q: "kargo ücreti",
      assignee: "unassigned",
      from: "2026-12-01",
      to: "2026-12-09",
    });
  });

  it("drops a reversed, partial or malformed range and odd assignees", () => {
    const none = { q: "", assignee: null, from: null, to: null };
    expect(parseLogSearch({ from: "2026-12-09", to: "2026-12-01" })).toEqual(
      none,
    );
    expect(parseLogSearch({ from: "2026-12-01" })).toEqual(none);
    expect(
      parseLogSearch({ from: "2026-13-45", to: "x", assignee: "x' or 1=1" }),
    ).toEqual(none);
    expect(parseLogSearch({ q: "a".repeat(300) }).q).toHaveLength(100);
    const member = "a1111111-1111-4111-8111-111111111111";
    expect(parseLogSearch({ assignee: member }).assignee).toBe(member);
  });

  it("escapes LIKE wildcards", () => {
    expect(likePattern("100%_a\\b")).toBe("%100\\%\\_a\\\\b%");
  });

  it("labels ids and durations", () => {
    expect(shortId("1a2b3c4d-0000")).toBe("#1a2b3c4d");
    expect(visitorLabel("abcdef12-9")).toBe("Anonim ziyaretçi #abcdef12");
    const at = (s: number) =>
      new Date(Date.UTC(2026, 0, 1, 0, 0, s)).toISOString();
    expect(durationLabel(at(0), at(45))).toBe("45 sn");
    expect(durationLabel(at(0), at(720))).toBe("12 dk");
    expect(durationLabel(at(0), at(3 * 3600 + 300))).toBe("3 sa 5 dk");
    expect(durationLabel(at(0), at(2 * 86400))).toBe("2 gün");
    expect(durationLabel(at(10), at(0))).toBe("0 sn");
  });
});
