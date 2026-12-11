import "server-only";

import { createClient } from "@/lib/supabase/server";

import type { HubSite } from "./assistant-hub-repository";
import {
  buildLogRows,
  type LeadBand,
  type LeadFilters,
  type LeadRoute,
  likePattern,
  type LogFilters,
  type LogRow,
  type LogSearch,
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

export type LogEntry = LogRow & {
  visitorId: string;
  /** The stored conversation summary; null until one is written. */
  summary: string | null;
};

export type ConversationLog = {
  sites: HubSite[];
  site: HubSite;
  rows: LogEntry[];
  /** True when the window holds more conversations than one page. */
  more: boolean;
};

/** Conversations of one site in a window, newest first, read under RLS. */
export async function loadConversationLog(
  organizationId: string,
  requested: string,
  filters: LogFilters,
  now = new Date(),
  search: LogSearch = { q: "", assignee: null, from: null, to: null },
): Promise<ConversationLog | null> {
  const client = await createClient();
  const picked = await pickSite(client, organizationId, requested);
  if (!picked) return null;
  // An exact range (whole days, UTC) replaces the window.
  const since = search.from
    ? `${search.from}T00:00:00.000Z`
    : new Date(now.getTime() - filters.days * DAY).toISOString();
  const until = search.to ? `${search.to}T23:59:59.999Z` : null;

  // "Search messages": conversations of this site with a matching message.
  let matching: string[] | null = null;
  if (search.q) {
    const { data, error } = await client
      .from("messages")
      .select("conversation_id, conversations!inner(site_id)")
      .eq("conversations.site_id", picked.site.id)
      .gte("created_at", since)
      .ilike("body", likePattern(search.q))
      .limit(1000);
    if (error) throw new Error("conversation_log_unavailable");
    matching = [...new Set((data ?? []).map((row) => row.conversation_id))];
    if (!matching.length) return { ...picked, rows: [], more: false };
  }

  let query = client
    .from("conversations")
    .select(
      "id, created_at, last_message_at, handed_off_at, visitor_message_count, visitor_id, summary",
    )
    .eq("site_id", picked.site.id)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(LOG_LIMIT + 1);
  if (until) query = query.lte("created_at", until);
  if (search.assignee === "unassigned") query = query.is("assigned_to", null);
  else if (search.assignee) query = query.eq("assigned_to", search.assignee);
  if (matching) query = query.in("id", matching.slice(0, 500));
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
  const extra = new Map(page.map((row) => [row.id, row]));
  return {
    ...picked,
    rows: rows
      .filter((row) => !filters.tag || row.tags.includes(filters.tag))
      .map((row) => ({
        ...row,
        visitorId: extra.get(row.id)!.visitor_id,
        summary: extra.get(row.id)!.summary,
      })),
    more: (conversations ?? []).length > LOG_LIMIT,
  };
}

/** Members a conversation can be assigned to, for the assignee filter. */
export async function loadAssignableMembers(organizationId: string) {
  const client = await createClient();
  const { data } = await client
    .from("memberships")
    .select("user_id, profiles(display_name)")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: true });
  return (data ?? []).map((member) => ({
    id: member.user_id,
    name: member.profiles?.display_name ?? "Adsız üye",
  }));
}

export type ThreadMessage = {
  id: string;
  role: string;
  /** Who wrote it when a person did: "human" for a team member. */
  senderType: string | null;
  body: string;
  createdAt: string;
  feedback: number | null;
  cited: boolean;
};

export type ConversationThread = {
  id: string;
  visitorId: string;
  startedAt: string;
  lastMessageAt: string;
  status: string;
  handedOffAt: string | null;
  summary: string | null;
  messages: ThreadMessage[];
  positive: number;
  negative: number;
  /** The visitor's earliest conversation on this site that the member sees. */
  firstSeenAt: string;
};

/** One conversation of a site, its messages oldest first, read under RLS. */
export async function loadConversationThread(
  siteId: string,
  conversationId: string,
): Promise<ConversationThread | null> {
  if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return null;
  const client = await createClient();
  const { data: conversation, error } = await client
    .from("conversations")
    .select(
      "id, visitor_id, created_at, last_message_at, status, handed_off_at, summary",
    )
    .eq("site_id", siteId)
    .eq("id", conversationId)
    .maybeSingle();
  if (error) throw new Error("conversation_log_unavailable");
  if (!conversation) return null;
  const [messages, first] = await Promise.all([
    client
      .from("messages")
      .select("id, role, sender_type, body, created_at, feedback, citations")
      .eq("conversation_id", conversation.id)
      .order("created_at", { ascending: true })
      .limit(500),
    client
      .from("conversations")
      .select("created_at")
      .eq("site_id", siteId)
      .eq("visitor_id", conversation.visitor_id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);
  if (messages.error) throw new Error("conversation_log_unavailable");
  const rows = (messages.data ?? []).map((message) => ({
    id: message.id,
    role: message.role,
    senderType: message.sender_type,
    body: message.body,
    createdAt: message.created_at,
    feedback: message.feedback,
    cited: Array.isArray(message.citations) && message.citations.length > 0,
  }));
  return {
    id: conversation.id,
    visitorId: conversation.visitor_id,
    startedAt: conversation.created_at,
    lastMessageAt: conversation.last_message_at,
    status: conversation.status,
    handedOffAt: conversation.handed_off_at,
    summary: conversation.summary,
    messages: rows,
    positive: rows.filter((message) => message.feedback === 1).length,
    negative: rows.filter((message) => message.feedback === -1).length,
    firstSeenAt: first.data?.created_at ?? conversation.created_at,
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
