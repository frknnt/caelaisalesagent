import "server-only";

import { createClient } from "@/lib/supabase/server";

import type { HubSite } from "./assistant-hub-repository";
import type { WidgetAppearanceInput } from "./widget-appearance";

export type AppearancePage = {
  sites: HubSite[];
  site: HubSite;
  look: WidgetAppearanceInput;
  /** From the draft or published agent; null before the first agent. */
  agentName: string | null;
  welcome: string | null;
};

/** The widget look of one site, read with the member's own client (RLS). */
export async function loadAppearance(
  organizationId: string,
  requestedSite: string,
): Promise<AppearancePage | null> {
  const client = await createClient();
  const { data: sites, error } = await client
    .from("sites")
    .select(
      "id, name, widget_accent_color, widget_position, widget_subtitle, widget_starters, widget_launcher_label, widget_offset_x, widget_offset_y",
    )
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .order("created_at", { ascending: true });
  if (error) throw new Error("appearance_unavailable");
  const { data: agents } = await client
    .from("agents")
    .select("site_id, published_version_id, draft_version_id")
    .eq("organization_id", organizationId);
  const withAgent = new Map(
    (agents ?? []).map((agent) => [
      agent.site_id,
      agent.draft_version_id ?? agent.published_version_id,
    ]),
  );
  // Without a choice, the newest site that has an agent (as the overview).
  const site =
    sites?.find((item) => item.id === requestedSite) ??
    sites?.findLast((item) => withAgent.has(item.id)) ??
    sites?.[0] ??
    null;
  if (!site) return null;

  const versionId = withAgent.get(site.id);
  const { data: version } = versionId
    ? await client
        .from("agent_versions")
        .select("agent_name, welcome_message")
        .eq("id", versionId)
        .maybeSingle()
    : { data: null };

  return {
    sites: (sites ?? []).map(({ id, name }) => ({ id, name })),
    site: { id: site.id, name: site.name },
    look: {
      accent: site.widget_accent_color,
      position:
        site.widget_position === "bottom-left" ? "bottom-left" : "bottom-right",
      subtitle: site.widget_subtitle ?? "",
      starters: site.widget_starters ?? [],
      launcherLabel: site.widget_launcher_label ?? "",
      offsetX: site.widget_offset_x ?? 0,
      offsetY: site.widget_offset_y ?? 0,
    },
    agentName: version?.agent_name ?? null,
    welcome: version?.welcome_message ?? null,
  };
}
