import { describe, expect, it } from "vitest";

import {
  extractFacts,
  findContradictions,
  type EvidenceChunk,
} from "@/lib/knowledge/conflicts";
import {
  buildKnowledgeGapReport,
  clusterQuestions,
  previewKnowledgeChange,
  type GapSource,
} from "@/lib/knowledge/gap-report";
import { DeterministicTestEmbeddingProvider } from "@/lib/knowledge/embeddings";
import {
  answerKnowledgeQuestion,
  type RetrievalHit,
} from "@/lib/knowledge/retrieval";
import { IngestionError } from "@/lib/knowledge/types";
import { crawlSite } from "@/lib/knowledge/crawler";

const chunk = (
  sourceId: string,
  content: string,
  sourceTitle = sourceId,
): EvidenceChunk => ({ sourceId, sourceTitle, content });

describe("fact extraction", () => {
  it("normalises Turkish prices, percentages and durations", () => {
    expect(
      extractFacts("Başlangıç paketi aylık 1.500 TL.").map((fact) => [
        fact.kind,
        fact.unit,
        fact.value,
        fact.subject,
      ]),
    ).toEqual([["price", "TRY", 1500, ["başla"]]]);
    expect(extractFacts("₺1.250,50 kurulum ücreti")[0]).toMatchObject({
      kind: "price",
      unit: "TRY",
      value: 1250.5,
    });
    expect(extractFacts("İlk ay %20 indirim")[0]).toMatchObject({
      kind: "percent",
      value: 20,
    });
    expect(extractFacts("İade süresi 2 haftadır.")[0]).toMatchObject({
      kind: "duration",
      value: 336,
    });
  });
});

describe("contradiction detection", () => {
  it("flags a price conflict for the same package", () => {
    const found = findContradictions([
      chunk("pricing", "Başlangıç paketi aylık 1.500 TL."),
      chunk("campaign", "Başlangıç paketi aylık 1.750 TL."),
    ]);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      kind: "price_conflict",
      factKind: "price",
      sides: [
        { sourceId: "campaign", display: "1.750 TL" },
        { sourceId: "pricing", display: "1.500 TL" },
      ],
    });
  });

  it("treats an unclear price subject as a conflict, never a guess", () => {
    expect(
      findContradictions([
        chunk("a", "Paket fiyatı 1.500 TL."),
        chunk("b", "Ücret: 2.000 TL"),
      ])[0]?.kind,
    ).toBe("price_conflict");
  });

  it("does not report a false conflict between different things", () => {
    expect(
      findContradictions([
        chunk("a", "Başlangıç paketi 1.500 TL. Kurulum 3 gün sürer."),
        chunk("b", "Kurumsal paket 4.000 TL. Teslimat 5 gün içinde yapılır."),
        chunk("c", "Destek 7/24 açıktır. 2 yıl garanti verilir."),
      ]),
    ).toEqual([]);
  });

  it("does not report equal values written differently or other currencies", () => {
    expect(
      findContradictions([
        chunk("a", "İade süresi 14 gündür."),
        chunk("b", "İade süresi 2 haftadır."),
        chunk("c", "Başlangıç paketi 1.500 TL."),
        chunk("d", "Başlangıç paketi $50."),
      ]),
    ).toEqual([]);
  });

  it("ignores differences inside one source and flags duration conflicts", () => {
    expect(
      findContradictions([
        chunk("a", "Başlangıç paketi 1.500 TL. Başlangıç paketi 1.750 TL."),
      ]),
    ).toEqual([]);
    expect(
      findContradictions([
        chunk("a", "İade süresi 14 gündür."),
        chunk("b", "İade süresi 30 gündür."),
      ])[0],
    ).toMatchObject({ kind: "contradiction", factKind: "duration" });
  });
});

describe("runtime answer with the detector", () => {
  const hit = (overrides: Partial<RetrievalHit>): RetrievalHit => ({
    chunkId: "chunk",
    sourceId: "source",
    title: "Source",
    url: null,
    page: null,
    snippet: "",
    freshUntil: "2027-01-01T00:00:00.000Z",
    lexicalRank: 1,
    semanticRank: 1,
    score: 1,
    ...overrides,
  });
  const ask = (hits: RetrievalHit[]) =>
    answerKnowledgeQuestion(
      { search: async () => hits },
      new DeterministicTestEmbeddingProvider(),
      { organizationId: "org", siteId: "site", query: "Fiyat nedir?" },
    );

  it("hands a price conflict to a human without choosing a price", async () => {
    const result = await ask([
      hit({ sourceId: "a", snippet: "Başlangıç paketi 1.500 TL." }),
      hit({
        sourceId: "b",
        chunkId: "b",
        snippet: "Başlangıç paketi 1.750 TL.",
      }),
    ]);
    expect(result).toMatchObject({ status: "conflicting", handoff: true });
    expect(result.answer).not.toMatch(/\d/);
  });

  it("answers when two sources talk about different things", async () => {
    const result = await ask([
      hit({ sourceId: "a", snippet: "Başlangıç paketi 1.500 TL." }),
      hit({ sourceId: "b", chunkId: "b", snippet: "Kurulum 3 gün sürer." }),
    ]);
    expect(result).toMatchObject({ status: "supported", handoff: false });
  });
});

describe("knowledge gap report", () => {
  const now = Date.parse("2026-12-06T12:00:00.000Z");
  const source = (overrides: Partial<GapSource>): GapSource => ({
    id: "s",
    name: "Source",
    sourceType: "url",
    publicationStatus: "approved",
    status: "ready",
    freshUntil: "2026-12-20T00:00:00.000Z",
    nextRecrawlAt: null,
    ...overrides,
  });

  it("clusters unanswered questions by topic and redacts contact details", () => {
    const clusters = clusterQuestions([
      {
        text: "Kargo ücreti ne kadar?",
        createdAt: "2026-12-01T00:00:00.000Z",
      },
      {
        text: "Kargo ücreti kaç TL, mail ali@example.com",
        createdAt: "2026-12-02T00:00:00.000Z",
      },
      {
        text: "Kargo ücretleri nedir",
        createdAt: "2026-12-03T00:00:00.000Z",
      },
      {
        text: "Hafta sonu açık mısınız?",
        createdAt: "2026-12-03T00:00:00.000Z",
      },
    ]);
    expect(clusters[0]).toMatchObject({ count: 3 });
    expect(clusters[0]?.label).toMatch(/kargo/);
    expect(clusters[1]).toMatchObject({ count: 1 });
    expect(
      clusters.flatMap((cluster) => cluster.examples).join(" "),
    ).not.toMatch(/example\.com/);
  });

  it("reports price conflicts of served sources only, never of a disabled source", () => {
    const report = buildKnowledgeGapReport({
      now,
      sources: [
        source({ id: "a", name: "Pricing" }),
        source({ id: "b", name: "Campaign" }),
        source({ id: "c", name: "Old list", publicationStatus: "disabled" }),
        source({
          id: "d",
          name: "Stale list",
          freshUntil: "2026-12-01T00:00:00.000Z",
        }),
      ],
      chunks: [
        { sourceId: "a", content: "Başlangıç paketi 1.500 TL." },
        { sourceId: "b", content: "Başlangıç paketi 1.750 TL." },
        { sourceId: "c", content: "Başlangıç paketi 990 TL." },
        { sourceId: "d", content: "Başlangıç paketi 1.200 TL." },
      ],
      questions: [],
      pendingReviewSourceIds: [],
    });
    expect(report.priceConflicts).toHaveLength(1);
    expect(
      report.priceConflicts[0]?.sides.map((side) => side.sourceTitle).sort(),
    ).toEqual(["Campaign", "Pricing"]);
    expect(report.servedSources).toBe(2);
    expect(report.excludedSources).toBe(2);
    expect(report.freshness).toEqual([
      expect.objectContaining({ sourceId: "d", state: "stale" }),
    ]);
  });

  it("lists sources awaiting review, failed after a deleted page, or expiring", () => {
    const report = buildKnowledgeGapReport({
      now,
      sources: [
        source({ id: "a", name: "Pricing" }),
        source({ id: "b", name: "Deleted page", status: "failed" }),
        source({
          id: "c",
          name: "Soon",
          freshUntil: "2026-12-07T00:00:00.000Z",
        }),
      ],
      chunks: [],
      questions: [
        { text: "Fiyat nedir?", createdAt: "2026-12-05T00:00:00.000Z" },
      ],
      pendingReviewSourceIds: ["a"],
    });
    expect(report.freshness.map((item) => [item.sourceId, item.state])).toEqual(
      [
        ["a", "awaiting_review"],
        ["b", "failed"],
        ["c", "expiring"],
      ],
    );
    expect(report.unansweredTotal).toBe(1);
  });

  it("previews price lines that would enter and leave production", () => {
    const preview = previewKnowledgeChange(
      [{ content: "Başlangıç paketi 1.500 TL.\nKurulum 3 gün sürer." }],
      [{ content: "Başlangıç paketi 1.750 TL.\nKurulum 3 gün sürer." }],
    );
    expect(preview).toEqual({
      added: ["Başlangıç paketi 1.750 TL."],
      removed: ["Başlangıç paketi 1.500 TL."],
      priceBefore: ["Başlangıç paketi 1.500 TL."],
      priceAfter: ["Başlangıç paketi 1.750 TL."],
      truncated: false,
    });
  });
});

describe("deleted pages during a crawl", () => {
  const html = (body: string) =>
    new Response(`<html><body>${body}</body></html>`, {
      headers: { "content-type": "text/html" },
    });
  const deps = (pages: Record<string, string>) => ({
    resolve: async () => ["203.0.113.10"],
    fetch: async (input: string | URL | Request) => {
      const page = pages[String(input)];
      return page === undefined
        ? new Response("gone", { status: 404 })
        : html(page);
    },
  });

  it("drops a deleted linked page from the new version", async () => {
    const documents = await crawlSite(
      "https://example.test/",
      ["example.test"],
      deps({ "https://example.test/": 'Home <a href="/old">Old</a>' }),
      { maxPages: 5, maxDepth: 1, maxBytesPerPage: 10_000 },
    );
    expect(documents.map((document) => document.canonicalUrl)).toEqual([
      "https://example.test/",
    ]);
  });

  it("fails a deleted start page as gone, without retry", async () => {
    const error = await crawlSite(
      "https://example.test/pricing",
      ["example.test"],
      deps({}),
      { maxPages: 1, maxDepth: 0, maxBytesPerPage: 10_000 },
    ).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(IngestionError);
    expect(error).toMatchObject({ code: "CRAWL_PAGE_GONE", retryable: false });
  });
});
