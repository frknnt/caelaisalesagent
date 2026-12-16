import { describe, expect, it } from "vitest";

import {
  paginate,
  parseKnowledgeView,
  qaSource,
  tabOfSourceType,
  trainingTime,
  trainingFailure,
} from "@/lib/knowledge/panel";

describe("knowledge panel view", () => {
  it("shows elapsed queue time and freezes duration on completion", () => {
    const start = "2026-12-16T09:00:00Z";
    const now = Date.parse(start) + 3660000;
    expect(trainingTime(start, null, now)).toBe("1 sa 1 dk");
    expect(trainingTime(start, "2026-12-16T09:01:12Z", now)).toBe("1 dk 12 sn");
    expect(trainingTime(start, start, now)).toBe("1 sn’den az");
    expect(trainingFailure("EMBEDDING_PROVIDER_UNAVAILABLE")).toBe(
      "sağlayıcı yapılandırılmadı",
    );
  });
  it("falls back to links, 10 per page, first page", () => {
    expect(parseKnowledgeView({})).toEqual({ tab: "links", per: 10, page: 1 });
    expect(parseKnowledgeView({ tab: "x", per: "7", page: "-2" })).toEqual({
      tab: "links",
      per: 10,
      page: 1,
    });
    expect(parseKnowledgeView({ tab: "qa", per: "50", page: "3" })).toEqual({
      tab: "qa",
      per: 50,
      page: 3,
    });
  });

  it("puts each source type on its tab", () => {
    expect(tabOfSourceType("site")).toBe("links");
    expect(tabOfSourceType("url")).toBe("links");
    expect(tabOfSourceType("file")).toBe("files");
    expect(tabOfSourceType("faq")).toBe("qa");
    expect(tabOfSourceType("manual")).toBe("text");
  });

  it("shows the last page for a page past the end", () => {
    const items = Array.from({ length: 23 }, (_, i) => i);
    expect(paginate(items, 10, 1)).toEqual({
      items: items.slice(0, 10),
      page: 1,
      pages: 3,
    });
    expect(paginate(items, 10, 9)).toEqual({
      items: [20, 21, 22],
      page: 3,
      pages: 3,
    });
    expect(paginate([], 10, 2)).toEqual({ items: [], page: 1, pages: 1 });
  });
});

describe("question-answer source", () => {
  it("builds the FAQ text and uses the question as the name", () => {
    expect(qaSource("  Kargo   ücreti nedir? ", " 50 TL. ")).toEqual({
      name: "Kargo ücreti nedir?",
      text: "Soru: Kargo ücreti nedir?\nCevap: 50 TL.",
    });
  });

  it("cuts a long question to the name limit", () => {
    const result = qaSource("a".repeat(200), "b");
    expect("name" in result && result.name.length).toBe(160);
  });

  it("refuses an empty or too long question or answer", () => {
    expect(qaSource("a", "b")).toEqual({ error: "INVALID_QA_QUESTION" });
    expect(qaSource("a".repeat(301), "b")).toEqual({
      error: "INVALID_QA_QUESTION",
    });
    expect(qaSource("Soru?", "  ")).toEqual({ error: "INVALID_QA_ANSWER" });
    expect(qaSource("Soru?", "b".repeat(4001))).toEqual({
      error: "INVALID_QA_ANSWER",
    });
  });
});
