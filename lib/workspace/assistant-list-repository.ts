import "server-only";

import { createClient } from "@/lib/supabase/server";

import { agentStatus } from "./assistant-hub";
import { isAssistantLine } from "./assistant-line";
import type { AssistantCard } from "./assistant-list";

/** Upper bound for one page; plans allow far fewer assistants than this. */
const MAX_ASSISTANTS = 48;

type Client = Awaited<ReturnType<typeof createClient>>;

async function headCount(
  build: () => PromiseLike<{ count: number | null; error: unknown }>,
) {
  try {
    const { count, error } = await build();
    return error ? null : (count ?? 0);
  } catch {
    return null;
  }
}

function countsFor(client: Client, siteId: string) {
  return Promise.all([
    headCount(() =>
      client
        .from("conversations")
        .select("id", { count: "exact", head: true })
        .eq("site_id", siteId),
    ),
    headCount(() =>
      client
        .from("knowledge_sources")
        .select("id", { count: "exact", head: true })
        .eq("site_id", siteId)
        .eq("publication_status", "approved"),
    ),
  ]);
}

/**
 * The organization's assistants, read with the member's own client so RLS
 * decides what is visible. A failed list throws; a failed count is null.
 */
export async function loadAssistantList(
  organizationId: string,
): Promise<AssistantCard[]> {
  const client = await createClient();
  const [sites, agents, setups] = await Promise.all([
    client
      .from("sites")
      .select("id, name, updated_at")
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("created_at", { ascending: true })
      .limit(MAX_ASSISTANTS),
    client
      .from("agents")
      .select(
        "site_id, published_version_id, draft_version_id, emergency_stop, operation_mode, updated_at",
      )
      .eq("organization_id", organizationId),
    client
      .from("assistant_setups")
      .select("site_id, line")
      .eq("organization_id", organizationId),
  ]);
  if (sites.error || agents.error)
    throw new Error("ASSISTANT_LIST_UNAVAILABLE");

  const agentBySite = new Map(
    (agents.data ?? []).map((agent) => [agent.site_id, agent]),
  );
  const lineBySite = new Map(
    (setups.data ?? []).map((setup) => [setup.site_id, setup.line]),
  );
  const versionIds = (agents.data ?? []).flatMap((agent) => {
    const id = agent.published_version_id ?? agent.draft_version_id;
    return id ? [id] : [];
  });
  const { data: versions } = versionIds.length
    ? await client
        .from("agent_versions")
        .select("id, agent_name, model")
        .in("id", versionIds)
    : { data: [] };
  const versionById = new Map(
    (versions ?? []).map((version) => [version.id, version]),
  );

  const rows = sites.data ?? [];
  const counts = await Promise.all(
    rows.map((site) => countsFor(client, site.id)),
  );

  return rows.map((site, index) => {
    const agent = agentBySite.get(site.id) ?? null;
    const versionId = agent?.published_version_id ?? agent?.draft_version_id;
    const version = versionId ? versionById.get(versionId) : undefined;
    const line = lineBySite.get(site.id);
    const [conversations, approvedSources] = counts[index] ?? [null, null];
    const updatedAt =
      agent && Date.parse(agent.updated_at) > Date.parse(site.updated_at)
        ? agent.updated_at
        : site.updated_at;
    return {
      siteId: site.id,
      name: version?.agent_name ?? site.name,
      siteName: site.name,
      line: isAssistantLine(line) ? line : null,
      status: agentStatus(agent),
      model: version?.model ?? null,
      updatedAt,
      conversations,
      approvedSources,
    };
  });
}
