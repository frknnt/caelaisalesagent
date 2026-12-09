import "server-only";

import { createClient } from "@/lib/supabase/server";

import {
  toConversationStats,
  type ConversationStats,
} from "./conversation-stats";

/**
 * Counts for the analytics page, read with the member's own client so RLS
 * decides what is visible. RLS hides rows without an error, so a count the
 * role may not see (connector runs: owner, admin and sales) is not queried
 * and stays null instead of reading as zero.
 */
export async function loadConversationStats(input: {
  organizationId: string;
  from: Date;
  to: Date;
  canSeeConnectors: boolean;
}): Promise<ConversationStats> {
  const client = await createClient();
  const from = input.from.toISOString();
  const to = input.to.toISOString();
  const head = { count: "exact" as const, head: true };
  const org = input.organizationId;
  const [
    conversations,
    messages,
    positive,
    negative,
    leads,
    handoffs,
    connectorCalls,
  ] = await Promise.all([
    client
      .from("conversations")
      .select("id", head)
      .eq("organization_id", org)
      .gte("created_at", from)
      .lt("created_at", to),
    client
      .from("messages")
      .select("id", head)
      .eq("organization_id", org)
      .gte("created_at", from)
      .lt("created_at", to),
    client
      .from("messages")
      .select("id", head)
      .eq("organization_id", org)
      .eq("feedback", 1)
      .gte("created_at", from)
      .lt("created_at", to),
    client
      .from("messages")
      .select("id", head)
      .eq("organization_id", org)
      .eq("feedback", -1)
      .gte("created_at", from)
      .lt("created_at", to),
    client
      .from("lead_qualifications")
      .select("conversation_id", head)
      .eq("organization_id", org)
      .gte("created_at", from)
      .lt("created_at", to),
    client
      .from("conversations")
      .select("id", head)
      .eq("organization_id", org)
      .gte("handed_off_at", from)
      .lt("handed_off_at", to),
    input.canSeeConnectors
      ? client
          .from("connector_runs")
          .select("id", head)
          .eq("organization_id", org)
          .gte("created_at", from)
          .lt("created_at", to)
      : Promise.resolve({ count: null, error: "not_permitted" }),
  ]);
  return toConversationStats({
    conversations,
    messages,
    positive,
    negative,
    leads,
    handoffs,
    connectorCalls,
  });
}
