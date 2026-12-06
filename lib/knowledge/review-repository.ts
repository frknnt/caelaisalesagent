import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/db/database.types";

import {
  buildKnowledgeGapReport,
  previewKnowledgeChange,
  type ChangePreview,
  type GapSource,
  type KnowledgeGapReport,
} from "./gap-report";

type Client = SupabaseClient<Database>;

export type KnowledgeReview = {
  id: string;
  sourceId: string;
  sourceName: string;
  kind: "content_changed" | "source_removed";
  status: string;
  riskFlags: string[];
  impact: Record<string, number>;
  errorCode: string | null;
  createdAt: string;
  decidedAt: string | null;
  decisionNote: string | null;
  rolledBackAt: string | null;
  preview: ChangePreview | null;
};

export type ReviewSource = GapSource & {
  freshnessTtlHours: number;
  lastCrawledAt: string | null;
};

export type KnowledgeReviewData = {
  sources: ReviewSource[];
  reviews: KnowledgeReview[];
  report: KnowledgeGapReport;
};

const WINDOW_DAYS = 30;

/** Postgres interval text ("30 days", "24:00:00", "1 day 02:00:00") in hours. */
export function intervalHours(value: unknown) {
  if (typeof value !== "string") return 0;
  const days = Number(/(-?\d+) days?/.exec(value)?.[1] ?? 0);
  const time = /(\d+):(\d+):(\d+)/.exec(value);
  return days * 24 + (time ? Number(time[1]) + Number(time[2]) / 60 : 0);
}

async function versionChunks(client: Client, versionIds: string[]) {
  const map = new Map<string, { content: string }[]>();
  if (!versionIds.length) return map;
  const { data, error } = await client
    .from("chunks")
    .select("version_id,content,ordinal")
    .in("version_id", versionIds)
    .order("ordinal")
    .limit(4000);
  if (error) throw new Error("KNOWLEDGE_CHUNKS_UNAVAILABLE");
  for (const row of data ?? []) {
    const list = map.get(row.version_id) ?? [];
    list.push({ content: row.content });
    map.set(row.version_id, list);
  }
  return map;
}

/** Visitor questions the agent answered without an approved source (handoff). */
async function unansweredQuestions(
  client: Client,
  organizationId: string,
  siteId: string,
  since: string,
) {
  const conversations = await client
    .from("conversations")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("site_id", siteId)
    .gte("last_message_at", since)
    .order("last_message_at", { ascending: false })
    .limit(500);
  if (conversations.error) throw new Error("KNOWLEDGE_GAPS_UNAVAILABLE");
  const ids = (conversations.data ?? []).map((row) => row.id);
  if (!ids.length) return [];
  const replies = await client
    .from("messages")
    .select("reply_to,created_at")
    .eq("organization_id", organizationId)
    .in("conversation_id", ids)
    .eq("role", "assistant")
    .eq("status", "completed")
    .eq("handoff", true)
    .eq("citations", "[]")
    .gte("created_at", since)
    .limit(1000);
  if (replies.error) throw new Error("KNOWLEDGE_GAPS_UNAVAILABLE");
  const questionIds = (replies.data ?? [])
    .map((row) => row.reply_to)
    .filter((id): id is string => Boolean(id));
  if (!questionIds.length) return [];
  const questions = await client
    .from("messages")
    .select("body,created_at")
    .eq("organization_id", organizationId)
    .in("id", questionIds.slice(0, 1000));
  if (questions.error) throw new Error("KNOWLEDGE_GAPS_UNAVAILABLE");
  return (questions.data ?? []).map((row) => ({
    text: row.body,
    createdAt: row.created_at,
  }));
}

export async function loadKnowledgeReviewData(
  client: Client,
  organizationId: string,
  siteId: string,
  now = Date.now(),
): Promise<KnowledgeReviewData> {
  const since = new Date(now - WINDOW_DAYS * 86_400_000).toISOString();
  const [sourceRows, reviewRows] = await Promise.all([
    client
      .from("knowledge_sources")
      .select(
        "id,name,source_type,publication_status,status,fresh_until,next_recrawl_at,freshness_ttl,last_crawled_at,current_version_id",
      )
      .eq("organization_id", organizationId)
      .eq("site_id", siteId)
      .order("name"),
    client
      .from("knowledge_change_reviews")
      .select(
        "id,source_id,kind,status,risk_flags,impact,error_code,created_at,decided_at,decision_note,rolled_back_at,base_version_id,candidate_version_id",
      )
      .eq("organization_id", organizationId)
      .eq("site_id", siteId)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  if (sourceRows.error || reviewRows.error)
    throw new Error("KNOWLEDGE_REVIEW_UNAVAILABLE");

  const sources: ReviewSource[] = (sourceRows.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    sourceType: row.source_type,
    publicationStatus: row.publication_status,
    status: row.status,
    freshUntil: row.fresh_until,
    nextRecrawlAt: row.next_recrawl_at,
    freshnessTtlHours: intervalHours(row.freshness_ttl),
    lastCrawledAt: row.last_crawled_at,
  }));
  const names = new Map(sources.map((source) => [source.id, source.name]));
  const servedVersions = (sourceRows.data ?? [])
    .filter(
      (row) =>
        row.publication_status === "approved" &&
        row.status === "ready" &&
        row.current_version_id,
    )
    .map((row) => row.current_version_id!);
  const open = (reviewRows.data ?? []).filter((row) =>
    ["pending", "approved"].includes(row.status),
  );
  const previewVersions = open.flatMap((row) =>
    [row.base_version_id, row.candidate_version_id].filter((id): id is string =>
      Boolean(id),
    ),
  );
  const [chunks, questions] = await Promise.all([
    versionChunks(client, [
      ...new Set([...servedVersions, ...previewVersions]),
    ]),
    unansweredQuestions(client, organizationId, siteId, since),
  ]);

  const versionOf = new Map(
    (sourceRows.data ?? []).map((row) => [row.id, row.current_version_id]),
  );
  const servedChunks = sources.flatMap((source) => {
    const version = versionOf.get(source.id);
    if (!version || !servedVersions.includes(version)) return [];
    return (chunks.get(version) ?? []).map((chunk) => ({
      sourceId: source.id,
      content: chunk.content,
    }));
  });

  const reviews: KnowledgeReview[] = (reviewRows.data ?? []).map((row) => ({
    id: row.id,
    sourceId: row.source_id,
    sourceName: names.get(row.source_id) ?? "Source",
    kind: row.kind as KnowledgeReview["kind"],
    status: row.status,
    riskFlags: row.risk_flags,
    impact: (row.impact ?? {}) as Record<string, number>,
    errorCode: row.error_code,
    createdAt: row.created_at,
    decidedAt: row.decided_at,
    decisionNote: row.decision_note,
    rolledBackAt: row.rolled_back_at,
    preview: ["pending", "approved"].includes(row.status)
      ? previewKnowledgeChange(
          row.base_version_id ? (chunks.get(row.base_version_id) ?? []) : [],
          row.candidate_version_id
            ? (chunks.get(row.candidate_version_id) ?? [])
            : [],
        )
      : null,
  }));

  return {
    sources,
    reviews,
    report: buildKnowledgeGapReport({
      sources,
      chunks: servedChunks,
      questions,
      pendingReviewSourceIds: reviews
        .filter((review) => review.status === "pending")
        .map((review) => review.sourceId),
      now,
    }),
  };
}
