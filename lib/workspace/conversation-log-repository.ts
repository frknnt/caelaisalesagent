import "server-only";

import { createClient } from "@/lib/supabase/server";

import type { HubSite } from "./assistant-hub-repository";
import {
  buildLogRows,
  type LeadBand,
  type LeadFilters,
  type LeadRoute,
  type LogFilters,
  type LogRow,
} from "./conversation-log";

const DAY = 86_400_000;
/** One page; the page says when there are more. */
export const LOG_LIMIT = 100;

type Client = Awaited<ReturnType<typeof createClient>>;

async function pickSite(
  client: Client,
  organizationId: string,
  requested: string,
): Promise<{ sites: HubSite[]; site: HubSite } | null> {
  const { data: sites, error } = await client
    .from("sites")
    .select("id, name")
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .order("created_at", { ascending: true });
  if (error) throw new Error("conversation_log_unavailable");
  const { data: agents } = await client
    .from("agents")
    .select("site_id")
    .eq("organization_id", organizationId);
  const withAgent = new Set((agents ?? []).map((agent) => agent.site_id));
  const site =
    sites?.find((item) => item.id === requested) ??
    sites?.findLast((item) => withAgent.has(item.id)) ??
    sites?.[0] ??
    null;
  return site ? { sites: sites ?? [], site } : null;
}

export type ConversationLog = {
  sites: HubSite[];
  site: HubSite;
  rows: LogRow[];
  /** True when the window holds more conversations than one page. */
  more: boolean;
};

/** Conversations of one site in a window, newest first, read under RLS. */
export async function loadConversationLog(
  organizationId: string,
  requested: string,
  filters: LogFilters,
  now = new Date(),
): Promise<ConversationLog | null> {
  const client = await createClient();
  const picked = await pickSite(client, organizationId, requested);
  if (!picked) return null;
  const since = new Date(now.getTime() - filters.days * DAY).toISOString();

  let query = client
    .from("conversations")
    .select(
      "id, created_at, last_message_at, handed_off_at, visitor_message_count",
    )
    .eq("site_id", picked.site.id)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(LOG_LIMIT + 1);
  if (filters.tag === "handed_off")
    query = query.not("handed_off_at", "is", null);
  const { data: conversations, error } = await query;
  if (error) throw new Error("conversation_log_unavailable");
  const page = (conversations ?? []).slice(0, LOG_LIMIT);
  const ids = page.map((conversation) => conversation.id);

  // Small, targeted reads: each holds at most a few rows per conversation.
  const ofIds = (rows: { conversation_id: string }[] | null) =>
    new Set((rows ?? []).map((row) => row.conversation_id));
  const results = ids.length
    ? await Promise.all([
        client
          .from("messages")
          .select("conversation_id")
          .in("conversation_id", ids)
          .eq("role", "assistant")
          .eq("citations", "[]"),
        client
          .from("messages")
          .select("conversation_id")
          .in("conversation_id", ids)
          .eq("feedback", -1),
        client
          .from("messages")
          .select("conversation_id")
          .in("conversation_id", ids)
          .eq("feedback", 1),
        client
          .from("lead_qualifications")
          .select("conversation_id")
          .in("conversation_id", ids)
          .eq("band", "qualified"),
        client
          .from("messages")
          .select("conversation_id, body")
          .in("conversation_id", ids)
          .eq("role", "visitor")
          .order("created_at", { ascending: true }),
      ])
    : null;
  if (results?.some((result) => result.error))
    throw new Error("conversation_log_unavailable");
  const openings = new Map<string, string>();
  for (const message of results?.[4].data ?? [])
    if (!openings.has(message.conversation_id))
      openings.set(message.conversation_id, message.body);

  const rows = buildLogRows(page, {
    uncited: ofIds(results?.[0].data ?? null),
    negative: ofIds(results?.[1].data ?? null),
    positive: ofIds(results?.[2].data ?? null),
    qualified: ofIds(results?.[3].data ?? null),
    openings,
  });
  return {
    ...picked,
    rows: filters.tag
      ? rows.filter((row) => row.tags.includes(filters.tag!))
      : rows,
    more: (conversations ?? []).length > LOG_LIMIT,
  };
}

export type LeadRow = {
  id: string;
  conversationId: string;
  createdAt: string;
  score: number;
  band: LeadBand;
  route: LeadRoute;
  summary: string | null;
  need: string | null;
};

export type LeadList = {
  sites: HubSite[];
  site: HubSite;
  rows: LeadRow[];
  more: boolean;
};

/** The latest qualification of each conversation in the window. */
export async function loadLeads(
  organizationId: string,
  requested: string,
  filters: LeadFilters,
  now = new Date(),
): Promise<LeadList | null> {
  const client = await createClient();
  const picked = await pickSite(client, organizationId, requested);
  if (!picked) return null;
  const since = new Date(now.getTime() - filters.days * DAY).toISOString();

  let query = client
    .from("lead_qualifications")
    .select(
      "id, conversation_id, created_at, score, band, recommended_route, narrative_summary, dossier",
    )
    .eq("site_id", picked.site.id)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(LOG_LIMIT * 3);
  if (filters.band) query = query.eq("band", filters.band);
  if (filters.route) query = query.eq("recommended_route", filters.route);
  const { data, error } = await query;
  if (error) throw new Error("leads_unavailable");

  // A conversation can be scored again as it goes on; keep the newest.
  const seen = new Set<string>();
  const rows: LeadRow[] = [];
  for (const row of data ?? []) {
    if (seen.has(row.conversation_id)) continue;
    seen.add(row.conversation_id);
    const dossier = (row.dossier ?? {}) as Record<string, unknown>;
    rows.push({
      id: row.id,
      conversationId: row.conversation_id,
      createdAt: row.created_at,
      score: row.score,
      band: row.band as LeadBand,
      route: row.recommended_route as LeadRoute,
      summary: row.narrative_summary,
      need: typeof dossier.need === "string" ? dossier.need : null,
    });
  }
  return {
    ...picked,
    rows: rows.slice(0, LOG_LIMIT),
    more: rows.length > LOG_LIMIT,
  };
}
