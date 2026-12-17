import "server-only";

import { loadBillingOverview } from "@/lib/billing/repository";
import { createClient } from "@/lib/supabase/server";

/** Istanbul has been on a fixed UTC+3 offset since 2016. */
const ISTANBUL_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

export type MonthWindow = {
  start: Date;
  now: Date;
  previousStart: Date;
  previousEnd: Date;
  daysInMonth: number;
  elapsedDays: number;
};

/** Month-to-date in Istanbul, compared with the same span of last month. */
export function monthWindow(now = new Date()): MonthWindow {
  const local = new Date(now.getTime() + ISTANBUL_OFFSET_MS);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  const start = new Date(Date.UTC(year, month, 1) - ISTANBUL_OFFSET_MS);
  const previousStart = new Date(
    Date.UTC(year, month - 1, 1) - ISTANBUL_OFFSET_MS,
  );
  const elapsed = now.getTime() - start.getTime();
  const previousEnd = new Date(
    Math.min(previousStart.getTime() + elapsed, start.getTime()),
  );
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return {
    start,
    now,
    previousStart,
    previousEnd,
    daysInMonth,
    elapsedDays: Math.min(daysInMonth, Math.floor(elapsed / DAY_MS) + 1),
  };
}

/** Percent change, or null when there is nothing to compare against. */
export function percentChange(current: number, previous: number) {
  if (previous <= 0) return null;
  const change = ((current - previous) / previous) * 100;
  // Round half away from zero so a fall reads like a rise of the same size.
  return Math.sign(change) * Math.round(Math.abs(change));
}

/** Buckets timestamps into one count per elapsed day of the month. */
export function dailyCounts(timestamps: string[], window: MonthWindow) {
  const counts = Array.from({ length: window.elapsedDays }, () => 0);
  for (const value of timestamps) {
    const index = Math.floor(
      (new Date(value).getTime() - window.start.getTime()) / DAY_MS,
    );
    if (index >= 0 && index < counts.length)
      counts[index] = (counts[index] ?? 0) + 1;
  }
  return counts;
}

export type Metric = { current: number; previous: number };

export type RecentConversation = {
  id: string;
  title: string;
  detail: string;
  handedOff: boolean;
  lastMessageAt: string;
};

export type AgentStatus = "live" | "draft" | "stopped" | "none";

export type WorkspaceOverview = {
  window: MonthWindow;
  conversations: Metric;
  messages: Metric;
  leads: Metric;
  handoffs: Metric;
  daily: number[];
  recent: RecentConversation[];
  agent: { status: AgentStatus; mode: string | null; count: number };
  unanswered: number;
  quota: {
    /** "pending" until Cael staff assign the plan: no live replies yet. */
    status: string;
    planName: string;
    used: number;
    limit: number | null;
    periodEnd: string;
    /** Stock and flow meters of the plan, for the first-agent screen. */
    meters: {
      metric: "agent" | "site" | "message";
      used: number;
      limit: number | null;
    }[];
  } | null;
  failed: string[];
};

type Client = Awaited<ReturnType<typeof createClient>>;

const leadName = (context: unknown) => {
  if (!context || typeof context !== "object" || Array.isArray(context))
    return null;
  const record = context as Record<string, unknown>;
  for (const key of ["name", "full_name", "fullName", "company"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim())
      return value.trim().slice(0, 60);
  }
  return null;
};

async function count(
  build: () => PromiseLike<{ count: number | null; error: unknown }>,
) {
  const { count: total, error } = await build();
  if (error) throw new Error("OVERVIEW_COUNT_UNAVAILABLE");
  return total ?? 0;
}

async function loadMetrics(
  client: Client,
  organizationId: string,
  window: MonthWindow,
) {
  const range = (from: Date, to: Date) => [
    from.toISOString(),
    to.toISOString(),
  ];
  const spans = [
    range(window.start, window.now),
    range(window.previousStart, window.previousEnd),
  ];
  const pair = async (
    table: "conversations" | "messages" | "lead_qualifications",
    column: "created_at" | "handed_off_at",
  ) => {
    const [current, previous] = await Promise.all(
      spans.map(([from, to]) =>
        count(() =>
          client
            .from(table)
            .select("id", { count: "exact", head: true })
            .eq("organization_id", organizationId)
            .gte(column, from)
            .lt(column, to),
        ),
      ),
    );
    return { current: current ?? 0, previous: previous ?? 0 };
  };
  const [conversations, messages, leads, handoffs] = await Promise.all([
    pair("conversations", "created_at"),
    pair("messages", "created_at"),
    pair("lead_qualifications", "created_at"),
    pair("conversations", "handed_off_at"),
  ]);
  return { conversations, messages, leads, handoffs };
}

async function loadDaily(
  client: Client,
  organizationId: string,
  window: MonthWindow,
) {
  const { data, error } = await client
    .from("conversations")
    .select("created_at")
    .eq("organization_id", organizationId)
    .gte("created_at", window.start.toISOString())
    .order("created_at", { ascending: true })
    .limit(5000);
  if (error) throw new Error("OVERVIEW_DAILY_UNAVAILABLE");
  return dailyCounts(
    (data ?? []).map((row) => row.created_at),
    window,
  );
}

async function loadRecent(
  client: Client,
  organizationId: string,
): Promise<RecentConversation[]> {
  const { data, error } = await client
    .from("conversations")
    .select("id,handoff_state,summary,lead_context,last_message_at")
    .eq("organization_id", organizationId)
    .order("last_message_at", { ascending: false })
    .limit(4);
  if (error) throw new Error("OVERVIEW_RECENT_UNAVAILABLE");
  const rows = data ?? [];
  const ids = rows.map((row) => row.id);
  const latest = new Map<string, string>();
  if (ids.length) {
    const { data: messages } = await client
      .from("messages")
      .select("conversation_id,body")
      .eq("organization_id", organizationId)
      .eq("sender_type", "visitor")
      .in("conversation_id", ids)
      .order("created_at", { ascending: false })
      .limit(40);
    for (const message of messages ?? [])
      if (!latest.has(message.conversation_id))
        latest.set(message.conversation_id, message.body);
  }
  return rows.map((row) => ({
    id: row.id,
    title: leadName(row.lead_context) ?? `Ziyaretçi ${row.id.slice(0, 4)}`,
    detail: (row.summary ?? latest.get(row.id) ?? "Henüz mesaj yok")
      .replace(/\s+/g, " ")
      .slice(0, 90),
    handedOff: row.handoff_state === "human",
    lastMessageAt: row.last_message_at,
  }));
}

async function loadAgent(
  client: Client,
  organizationId: string,
): Promise<WorkspaceOverview["agent"]> {
  const { data, error } = await client
    .from("agents")
    .select("operation_mode,emergency_stop,published_version_id,updated_at")
    .eq("organization_id", organizationId)
    .order("updated_at", { ascending: false })
    .limit(20);
  if (error) throw new Error("OVERVIEW_AGENT_UNAVAILABLE");
  const agents = data ?? [];
  if (!agents.length) return { status: "none", mode: null, count: 0 };
  const live = agents.find(
    (agent) =>
      agent.published_version_id &&
      !agent.emergency_stop &&
      agent.operation_mode !== "off",
  );
  const primary = live ?? agents[0];
  const status: AgentStatus = live
    ? "live"
    : agents.some((agent) => agent.emergency_stop)
      ? "stopped"
      : "draft";
  return {
    status,
    mode: primary?.operation_mode ?? null,
    count: agents.length,
  };
}

/** Visitor questions answered by handoff because no approved source matched. */
async function loadUnanswered(
  client: Client,
  organizationId: string,
  window: MonthWindow,
) {
  return count(() =>
    client
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("role", "assistant")
      .eq("status", "completed")
      .eq("handoff", true)
      .eq("citations", "[]")
      .gte("created_at", window.start.toISOString()),
  );
}

async function loadQuota(organizationId: string) {
  const billing = await loadBillingOverview(organizationId);
  const usage = billing.usage.find((item) => item.metric === "message");
  return {
    status: billing.status,
    planName: billing.planName,
    used: usage?.used ?? 0,
    limit:
      usage?.hardLimit == null ? null : usage.hardLimit + usage.graceAmount,
    periodEnd: billing.periodEnd,
    meters: (["agent", "site", "message"] as const).map((metric) => {
      const item = billing.usage.find((entry) => entry.metric === metric);
      return {
        metric,
        used: item?.used ?? 0,
        limit:
          item?.hardLimit == null ? null : item.hardLimit + item.graceAmount,
      };
    }),
  };
}

const settle = async <T>(
  label: string,
  failed: string[],
  promise: Promise<T>,
  fallback: T,
) => {
  try {
    return await promise;
  } catch {
    failed.push(label);
    return fallback;
  }
};

/**
 * Everything the overview shows. Each block fails on its own so one missing
 * source degrades a card instead of the whole workspace.
 */
export async function loadWorkspaceOverview(
  organizationId: string,
  now = new Date(),
): Promise<WorkspaceOverview> {
  const client = await createClient();
  const window = monthWindow(now);
  const failed: string[] = [];
  const empty = { current: 0, previous: 0 };
  const [metrics, daily, recent, agent, unanswered, quota] = await Promise.all([
    settle("metrics", failed, loadMetrics(client, organizationId, window), {
      conversations: empty,
      messages: empty,
      leads: empty,
      handoffs: empty,
    }),
    settle("daily", failed, loadDaily(client, organizationId, window), []),
    settle("recent", failed, loadRecent(client, organizationId), []),
    settle("agent", failed, loadAgent(client, organizationId), {
      status: "none" as AgentStatus,
      mode: null,
      count: 0,
    }),
    settle(
      "unanswered",
      failed,
      loadUnanswered(client, organizationId, window),
      0,
    ),
    settle("quota", failed, loadQuota(organizationId), null),
  ]);
  return {
    window,
    ...metrics,
    daily,
    recent,
    agent,
    unanswered,
    quota,
    failed,
  };
}
