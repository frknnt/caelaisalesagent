import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { AnalyticsEvent, AnalyticsEventInput } from "./types";
import { buildAnalyticsReport } from "./report";

export const supabaseAnalyticsWriter = {
  async record({
    organizationId,
    siteId,
    event,
  }: {
    organizationId: string;
    siteId: string;
    event: AnalyticsEventInput;
  }) {
    const { data, error } = await createAdminClient().rpc(
      "record_analytics_event",
      {
        p_id: event.id,
        p_organization_id: organizationId,
        p_site_id: siteId,
        p_event_type: event.type,
        p_session_id: event.sessionId,
        p_lead_id: (event.leadId ?? null) as unknown as string,
        p_surface: event.surface,
        p_campaign: (event.campaign ?? null) as unknown as string,
        p_field_key: (event.fieldKey ?? null) as unknown as string,
        p_properties: event.properties ?? {},
        p_occurred_at: event.occurredAt,
      },
    );
    if (error) throw error;
    return data ? ("inserted" as const) : ("duplicate" as const);
  },
};

export async function loadAnalyticsReport(input: {
  organizationId: string;
  from: Date;
  to: Date;
  siteId?: string | null;
}) {
  const client = await createClient();
  let query = client
    .from("analytics_events")
    .select(
      "id,organization_id,site_id,event_type,session_id,lead_id,surface,campaign,field_key,properties,occurred_at",
    )
    .eq("organization_id", input.organizationId)
    .gte("occurred_at", input.from.toISOString())
    .lt("occurred_at", input.to.toISOString())
    .order("occurred_at", { ascending: true })
    .limit(10000);
  if (input.siteId) query = query.eq("site_id", input.siteId);
  const { data, error } = await query;
  if (error) throw error;
  const events: AnalyticsEvent[] = (data ?? []).map((row) => ({
    id: row.id,
    organizationId: row.organization_id,
    siteId: row.site_id,
    type: row.event_type as AnalyticsEvent["type"],
    sessionId: row.session_id,
    leadId: row.lead_id,
    surface: row.surface as AnalyticsEvent["surface"],
    campaign: row.campaign,
    fieldKey: row.field_key,
    properties: row.properties as NonNullable<AnalyticsEvent["properties"]>,
    occurredAt: row.occurred_at,
  }));
  return buildAnalyticsReport(events);
}
