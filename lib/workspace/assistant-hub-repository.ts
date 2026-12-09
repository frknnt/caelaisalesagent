import "server-only";

import { loadBillingOverview } from "@/lib/billing/repository";
import { createClient } from "@/lib/supabase/server";

import { isAssistantLine } from "./assistant-line";
import { agentStatus, type HubCounts, type HubFacts } from "./assistant-hub";
import { platformName } from "./assistant-setup";

const DAY = 86_400_000;

export type HubSite = { id: string; name: string };

export type AgentHub = {
  sites: HubSite[];
  site: HubSite;
  agentId: string | null;
  emergencyStop: boolean;
  agentName: string | null;
  /** This billing period's messages; null when billing could not be read. */
  messageUsage: { planName: string; used: number; limit: number | null } | null;
  model: string | null;
  updatedAt: string | null;
  hasWizardSetup: boolean;
  facts: HubFacts;
  counts: HubCounts | null;
  windowStart: Date;
};

/**
 * Everything the agent overview shows, read with the member's own client so
 * RLS decides what is visible. Counts that fail to load come back as null
 * and the page says so; nothing is filled in.
 */
export async function loadAgentHub(
  organizationId: string,
  requestedSite: string,
  now = new Date(),
): Promise<AgentHub | null> {
  const client = await createClient();
  const { data: sites, error } = await client
    .from("sites")
    .select("id, name")
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .order("created_at", { ascending: true });
  if (error) throw new Error("agent_hub_unavailable");
  // Without a choice, open the newest site that has an agent.
  const { data: agentSites } = await client
    .from("agents")
    .select("site_id")
    .eq("organization_id", organizationId);
  const withAgent = new Set((agentSites ?? []).map((row) => row.site_id));
  const site =
    sites?.find((item) => item.id === requestedSite) ??
    sites?.findLast((item) => withAgent.has(item.id)) ??
    sites?.[0] ??
    null;
  if (!site) return null;

  const since = new Date(now.getTime() - 7 * DAY);
  const sinceIso = since.toISOString();
  const [
    { data: agent },
    { data: sources },
    { data: domains },
    { data: setup },
    { count: anyConversation },
  ] = await Promise.all([
    client
      .from("agents")
      .select(
        "id, published_version_id, draft_version_id, emergency_stop, operation_mode, updated_at",
      )
      .eq("site_id", site.id)
      .maybeSingle(),
    client
      .from("knowledge_sources")
      .select("publication_status")
      .eq("site_id", site.id),
    client
      .from("domains")
      .select("verified_at")
      .eq("site_id", site.id)
      .not("verified_at", "is", null)
      .limit(1),
    client
      .from("assistant_setups")
      .select("line, platform, status")
      .eq("site_id", site.id)
      .maybeSingle(),
    client
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("site_id", site.id),
  ]);

  const versionId = agent?.published_version_id ?? agent?.draft_version_id;
  const { data: version } = versionId
    ? await client
        .from("agent_versions")
        .select("agent_name, model")
        .eq("id", versionId)
        .maybeSingle()
    : { data: null };

  const [counts, messageUsage] = await Promise.all([
    loadCounts(client, site.id, sinceIso),
    loadMessageUsage(organizationId),
  ]);
  const approved = (sources ?? []).filter(
    (source) => source.publication_status === "approved",
  ).length;
  const line = setup && isAssistantLine(setup.line) ? setup.line : null;

  return {
    sites: sites ?? [],
    site,
    agentId: agent?.id ?? null,
    emergencyStop: agent?.emergency_stop ?? false,
    agentName: version?.agent_name ?? null,
    messageUsage,
    model: version?.model ?? null,
    updatedAt: agent?.updated_at ?? null,
    hasWizardSetup: Boolean(setup),
    facts: {
      siteId: site.id,
      status: agentStatus(agent),
      approvedSources: approved,
      pendingSources: (sources ?? []).length - approved,
      verifiedDomain: (domains ?? []).length > 0,
      installed: setup?.status === "installed",
      hasConversations: (anyConversation ?? 0) > 0,
      platformName:
        line && setup?.platform ? platformName(line, setup.platform) : null,
    },
    counts,
    windowStart: since,
  };
}

async function loadCounts(
  client: Awaited<ReturnType<typeof createClient>>,
  siteId: string,
  sinceIso: string,
): Promise<HubCounts | null> {
  const head = { count: "exact" as const, head: true };
  const results = await Promise.all([
    client
      .from("conversations")
      .select("id", head)
      .eq("site_id", siteId)
      .gte("created_at", sinceIso),
    client
      .from("messages")
      .select("id, conversations!inner(site_id)", head)
      .eq("conversations.site_id", siteId)
      .gte("created_at", sinceIso),
    client
      .from("conversations")
      .select("id", head)
      .eq("site_id", siteId)
      .gte("handed_off_at", sinceIso),
    client
      .from("messages")
      .select("id, conversations!inner(site_id)", head)
      .eq("conversations.site_id", siteId)
      .eq("role", "assistant")
      .eq("citations", "[]")
      .gte("created_at", sinceIso),
    client
      .from("messages")
      .select("id, conversations!inner(site_id)", head)
      .eq("conversations.site_id", siteId)
      .eq("feedback", -1)
      .gte("created_at", sinceIso),
    client
      .from("conversion_completion_events")
      .select("id", head)
      .eq("site_id", siteId)
      .gte("created_at", sinceIso),
  ]);
  if (results.some((result) => result.error)) return null;
  const [conversations, messages, handedOff, uncited, negative, forms] =
    results.map((result) => result.count ?? 0) as [
      number,
      number,
      number,
      number,
      number,
      number,
    ];
  return {
    conversations,
    messages,
    handedOff,
    uncited,
    negative,
    formsSubmitted: forms,
  };
}

async function loadMessageUsage(organizationId: string) {
  try {
    const overview = await loadBillingOverview(organizationId);
    const message = overview.usage.find((item) => item.metric === "message");
    return message
      ? {
          planName: overview.planName,
          used: message.used,
          limit: message.hardLimit,
        }
      : null;
  } catch {
    return null;
  }
}
