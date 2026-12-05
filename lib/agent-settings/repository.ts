import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/db/database.types";
import { createAdminClient } from "@/lib/supabase/admin";

import type { AgentVersionSettings, RuntimeAgentSettings } from "./types";

type Client = SupabaseClient<Database>;

function mapVersion(
  row: Database["public"]["Tables"]["agent_versions"]["Row"],
  sourceIds: string[],
): AgentVersionSettings {
  return {
    id: row.id,
    agentId: row.agent_id,
    organizationId: row.organization_id,
    siteId: row.site_id,
    versionNumber: row.version_number,
    state: row.state as AgentVersionSettings["state"],
    agentName: row.agent_name,
    tone: row.tone as AgentVersionSettings["tone"],
    welcomeMessage: row.welcome_message,
    forbiddenTopics: row.forbidden_topics,
    handoffPolicy: row.handoff_policy as AgentVersionSettings["handoffPolicy"],
    provider: row.provider,
    model: row.model,
    perCallCostLimitMicros: Number(row.per_call_cost_limit_micros),
    dailyCostLimitMicros: Number(row.daily_cost_limit_micros),
    rateLimitPerMinute: row.rate_limit_per_minute,
    sourceIds,
    createdAt: row.created_at,
    publishedAt: row.published_at,
  };
}

export async function loadAgentVersion(client: Client, versionId: string) {
  const [{ data: version, error }, { data: sources }] = await Promise.all([
    client.from("agent_versions").select("*").eq("id", versionId).maybeSingle(),
    client
      .from("agent_version_sources")
      .select("source_id")
      .eq("version_id", versionId),
  ]);
  if (error || !version) return null;
  return mapVersion(
    version,
    (sources ?? []).map((item) => item.source_id),
  );
}

export async function loadPublishedAgentSettings(
  organizationId: string,
  siteId: string,
): Promise<RuntimeAgentSettings | null> {
  const client = createAdminClient();
  const { data: agent } = await client
    .from("agents")
    .select("id, emergency_stop, operation_mode, published_version_id")
    .eq("organization_id", organizationId)
    .eq("site_id", siteId)
    .maybeSingle();
  if (!agent?.published_version_id) return null;
  const version = await loadAgentVersion(client, agent.published_version_id);
  return version
    ? {
        ...version,
        emergencyStop: agent.emergency_stop,
        operationMode:
          agent.operation_mode === "off" || agent.operation_mode === "shadow"
            ? agent.operation_mode
            : "automatic",
      }
    : null;
}

export async function loadAgentOperationMode(
  organizationId: string,
  siteId: string,
): Promise<"off" | "shadow" | "automatic"> {
  const { data } = await createAdminClient()
    .from("agents")
    .select("operation_mode")
    .eq("organization_id", organizationId)
    .eq("site_id", siteId)
    .maybeSingle();
  return data?.operation_mode === "off" || data?.operation_mode === "shadow"
    ? data.operation_mode
    : "automatic";
}

export async function consumeAgentRateLimit(settings: RuntimeAgentSettings) {
  const { data, error } = await createAdminClient().rpc(
    "agent_consume_rate_limit",
    {
      p_site_id: settings.siteId,
      p_limit: settings.rateLimitPerMinute,
    },
  );
  if (error) return false;
  return Number(data) === 0;
}
