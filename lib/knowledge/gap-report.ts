/**
 * Knowledge gap report (P5.4): unanswered visitor questions clustered by topic,
 * contradictions and price conflicts between served sources, and freshness of
 * every source. Pure and deterministic; the caller loads tenant-scoped data.
 */
import { findContradictions, tokens, type Contradiction } from "./conflicts";
import {
  inspectSensitiveLines,
  redactSensitiveText,
} from "./sensitive-content";

export type GapSource = {
  id: string;
  name: string;
  sourceType: string;
  publicationStatus: string;
  status: string;
  freshUntil: string | null;
  nextRecrawlAt: string | null;
};

export type GapChunk = { sourceId: string; content: string };
export type GapQuestion = { text: string; createdAt: string };

export type TopicCluster = {
  label: string;
  count: number;
  examples: string[];
  lastAskedAt: string;
};

export type FreshnessItem = {
  sourceId: string;
  name: string;
  state: "stale" | "expiring" | "awaiting_review" | "failed";
  freshUntil: string | null;
};

export type KnowledgeGapReport = {
  unansweredTotal: number;
  unansweredTopics: TopicCluster[];
  contradictions: Contradiction[];
  priceConflicts: Contradiction[];
  freshness: FreshnessItem[];
  servedSources: number;
  excludedSources: number;
};

const sameStem = (left: string, right: string) =>
  left === right ||
  (Math.min(left.length, right.length) >= 4 &&
    (left.startsWith(right) || right.startsWith(left)));

function similarity(left: string[], right: string[]) {
  if (!left.length || !right.length) return 0;
  const shared = left.filter((token) =>
    right.some((other) => sameStem(token, other)),
  ).length;
  return shared / (left.length + right.length - shared);
}

/** Greedy, order-independent topic clustering of visitor questions. */
export function clusterQuestions(
  questions: GapQuestion[],
  options = { threshold: 0.34, maxClusters: 12, maxExamples: 2 },
): TopicCluster[] {
  const sorted = [...questions].sort((a, b) =>
    a.createdAt === b.createdAt
      ? a.text.localeCompare(b.text)
      : a.createdAt < b.createdAt
        ? -1
        : 1,
  );
  const clusters: Array<{
    tokens: string[];
    counts: Map<string, number>;
    words: Map<string, string>;
    items: GapQuestion[];
  }> = [];
  for (const question of sorted) {
    const text = redactSensitiveText(question.text);
    const words = tokens(text, true);
    if (!words.length) continue;
    let best: (typeof clusters)[number] | null = null;
    let bestScore = 0;
    for (const cluster of clusters) {
      const score = similarity(words, cluster.tokens);
      if (score > bestScore) {
        best = cluster;
        bestScore = score;
      }
    }
    if (!best || bestScore < options.threshold) {
      best = { tokens: [], counts: new Map(), words: new Map(), items: [] };
      clusters.push(best);
    }
    best.items.push(question);
    for (const token of words) {
      best.counts.set(token, (best.counts.get(token) ?? 0) + 1);
      if (!best.tokens.some((other) => sameStem(other, token)))
        best.tokens.push(token);
    }
    for (const word of text
      .normalize("NFC")
      .toLocaleLowerCase("tr")
      .split(/[^\p{L}]+/u)) {
      const key = tokens(word, true)[0];
      if (key && !best.words.has(key)) best.words.set(key, word);
    }
  }
  return clusters
    .map((cluster) => {
      const top = [...cluster.counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 3)
        .map(([token]) => cluster.words.get(token) ?? token);
      const items = [...cluster.items].reverse();
      return {
        label: top.join(" · "),
        count: cluster.items.length,
        examples: items
          .slice(0, options.maxExamples)
          .map((item) => redactSensitiveText(item.text).slice(0, 160)),
        lastAskedAt: items[0]?.createdAt ?? "",
      };
    })
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, options.maxClusters);
}

const served = (source: GapSource, now: number) =>
  source.publicationStatus === "approved" &&
  source.status === "ready" &&
  Boolean(source.freshUntil) &&
  new Date(source.freshUntil!).getTime() > now;

export function buildKnowledgeGapReport(input: {
  sources: GapSource[];
  chunks: GapChunk[];
  questions: GapQuestion[];
  pendingReviewSourceIds: string[];
  now?: number;
  expiringWithinHours?: number;
}): KnowledgeGapReport {
  const now = input.now ?? Date.now();
  const soon = now + (input.expiringWithinHours ?? 72) * 3_600_000;
  const servedSources = input.sources.filter((source) => served(source, now));
  const servedIds = new Set(servedSources.map((source) => source.id));
  const titles = new Map(
    input.sources.map((source) => [source.id, source.name]),
  );
  // Disabled, draft, failed and stale sources never reach visitors, so their
  // text cannot contradict what the agent says.
  const found = findContradictions(
    input.chunks
      .filter((chunk) => servedIds.has(chunk.sourceId))
      .map((chunk) => ({
        sourceId: chunk.sourceId,
        sourceTitle: titles.get(chunk.sourceId) ?? "Source",
        content: chunk.content,
      })),
  );
  const pending = new Set(input.pendingReviewSourceIds);
  const freshness: FreshnessItem[] = [];
  for (const source of input.sources) {
    if (source.publicationStatus !== "approved") continue;
    const until = source.freshUntil ? new Date(source.freshUntil).getTime() : 0;
    const item = (state: FreshnessItem["state"]) =>
      freshness.push({
        sourceId: source.id,
        name: source.name,
        state,
        freshUntil: source.freshUntil,
      });
    if (pending.has(source.id)) item("awaiting_review");
    else if (source.status === "failed") item("failed");
    else if (until <= now) item("stale");
    else if (until <= soon) item("expiring");
  }
  return {
    unansweredTotal: input.questions.length,
    unansweredTopics: clusterQuestions(input.questions),
    contradictions: found.filter((item) => item.kind === "contradiction"),
    priceConflicts: found.filter((item) => item.kind === "price_conflict"),
    freshness,
    servedSources: servedSources.length,
    excludedSources: input.sources.length - servedSources.length,
  };
}

export type ChangePreview = {
  added: string[];
  removed: string[];
  priceBefore: string[];
  priceAfter: string[];
  truncated: boolean;
};

const lines = (chunks: { content: string }[]) => {
  const result: string[] = [];
  for (const chunk of chunks)
    for (const line of chunk.content.split(/\r?\n/)) {
      const value = line.replace(/\s+/g, " ").trim();
      if (value && !result.includes(value)) result.push(value);
    }
  return result;
};

/** Line-level impact preview between the approved and the candidate version. */
export function previewKnowledgeChange(
  base: { content: string }[],
  candidate: { content: string }[],
  limit = 20,
): ChangePreview {
  const before = lines(base);
  const after = lines(candidate);
  const beforeSet = new Set(before);
  const afterSet = new Set(after);
  const removed = before.filter((line) => !afterSet.has(line));
  const added = after.filter((line) => !beforeSet.has(line));
  const priced = (items: string[]) =>
    items.filter((line) => inspectSensitiveLines(line)[0]?.hasPrice);
  const cut = (items: string[]) =>
    items.slice(0, limit).map((line) => line.slice(0, 240));
  return {
    added: cut(added),
    removed: cut(removed),
    priceBefore: cut(priced(removed)),
    priceAfter: cut(priced(added)),
    truncated: added.length > limit || removed.length > limit,
  };
}
