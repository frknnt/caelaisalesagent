import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { TriggerRule } from "@/widget/context";

import type { ContextStore } from "./context-handler";
import { publicRules, TRIGGER_COLUMNS, type TriggerRow } from "./triggers";

async function loadTriggerRows(siteId: string): Promise<TriggerRow[]> {
  const { data, error } = await createAdminClient()
    .from("widget_triggers")
    .select(TRIGGER_COLUMNS)
    .eq("site_id", siteId)
    .eq("enabled", true)
    .order("priority", { ascending: false })
    .limit(20);
  if (error) throw new Error("WIDGET_TRIGGERS_FAILED");
  return (data ?? []) as unknown as TriggerRow[];
}

/** Rules for the loader. A failure means no proactive prompt, never no widget. */
export async function loadPublicRules(siteId: string): Promise<TriggerRule[]> {
  try {
    return publicRules(await loadTriggerRows(siteId));
  } catch {
    return [];
  }
}

export const supabaseContextStore: ContextStore = {
  triggers: loadTriggerRows,

  async publishedSchema(siteId, schemaId) {
    const { data } = await createAdminClient()
      .from("conversion_schemas")
      .select("id, name")
      .eq("id", schemaId)
      .eq("site_id", siteId)
      .not("published_version_id", "is", null)
      .maybeSingle();
    return data ?? null;
  },

  async record(sessionId, context, triggerId) {
    const { error } = await createAdminClient().rpc(
      "record_widget_page_context",
      {
        p_session_id: sessionId,
        p_context: context,
        p_trigger_id: triggerId as string,
      },
    );
    if (error) throw new Error("WIDGET_CONTEXT_FAILED");
  },
};
