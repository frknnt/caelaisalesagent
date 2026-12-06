import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { buildRevenueReport } from "./report";
import type {
  CrmEventInput,
  CrmSource,
  CrmSyncState,
  RevenueOpportunity,
} from "./types";

export async function recordCrmEvent(
  event: CrmEventInput,
  source: Exclude<CrmSource, "manual">,
) {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("record_crm_outcome", {
    p_event_id: event.eventId,
    p_organization_id: event.organizationId,
    p_site_id: event.siteId,
    p_connector_config_id: event.connectorConfigId,
    p_external_id: event.externalId,
    ...(event.qualificationId
      ? { p_qualification_id: event.qualificationId }
      : {}),
    ...(event.leadId ? { p_lead_id: event.leadId } : {}),
    ...(event.sessionId ? { p_session_id: event.sessionId } : {}),
    ...(event.schemaVersionId
      ? { p_schema_version_id: event.schemaVersionId }
      : {}),
    ...(event.variantKey ? { p_variant_key: event.variantKey } : {}),
    p_source: source,
    p_event_kind: event.eventKind,
    ...(event.stageKey ? { p_stage_key: event.stageKey } : {}),
    ...(event.stageName ? { p_stage_name: event.stageName } : {}),
    ...(event.outcome ? { p_outcome: event.outcome } : {}),
    ...(event.lostReasonCode
      ? { p_lost_reason_code: event.lostReasonCode }
      : {}),
    ...(event.lostReasonLabel
      ? { p_lost_reason_label: event.lostReasonLabel }
      : {}),
    ...(event.revenueMinor != null
      ? { p_revenue_minor: event.revenueMinor }
      : {}),
    ...(event.currency ? { p_currency: event.currency } : {}),
    p_occurred_at: event.occurredAt,
  });
  if (error) throw error;
  return data as boolean;
}

export async function loadRevenueReport(input: {
  organizationId: string;
  from: Date;
  to: Date;
}) {
  const client = await createClient();
  const [opportunities, syncStates, sites, qualifications] = await Promise.all([
    client
      .from("crm_opportunities")
      .select(
        "id,qualification_id,lead_id,session_id,schema_version_id,variant_key,outcome,revenue_minor,currency,opened_at,closed_at,sync_status",
      )
      .eq("organization_id", input.organizationId)
      .limit(10000),
    client
      .from("crm_sync_states")
      .select("site_id,status,last_success_at,received_count")
      .eq("organization_id", input.organizationId),
    client
      .from("sites")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", input.organizationId),
    client
      .from("lead_qualifications")
      .select("id")
      .eq("organization_id", input.organizationId)
      .eq("band", "qualified")
      .gte("created_at", input.from.toISOString())
      .lt("created_at", input.to.toISOString())
      .limit(10000),
  ]);
  if (opportunities.error) throw opportunities.error;
  if (syncStates.error) throw syncStates.error;
  if (sites.error) throw sites.error;
  if (qualifications.error) throw qualifications.error;
  const scopedOpportunities = (opportunities.data ?? [])
    .map((row): RevenueOpportunity => ({
      id: row.id,
      qualificationId: row.qualification_id,
      leadId: row.lead_id,
      sessionId: row.session_id,
      schemaVersionId: row.schema_version_id,
      variantKey: row.variant_key,
      outcome: row.outcome as RevenueOpportunity["outcome"],
      revenueMinor: row.revenue_minor,
      currency: row.currency,
      openedAt: row.opened_at,
      closedAt: row.closed_at,
      syncStatus: row.sync_status as RevenueOpportunity["syncStatus"],
    }))
    .filter((row) => {
      const reportAt = row.closedAt ?? row.openedAt;
      if (!reportAt) return false;
      const value = new Date(reportAt).getTime();
      return value >= input.from.getTime() && value < input.to.getTime();
    });
  return buildRevenueReport({
    opportunities: scopedOpportunities,
    syncStates: (syncStates.data ?? []).map((row): CrmSyncState => ({
      siteId: row.site_id,
      status: row.status as CrmSyncState["status"],
      lastSuccessAt: row.last_success_at,
      receivedCount: Number(row.received_count),
    })),
    siteCount: sites.count ?? 0,
    qualifiedLeadIds: (qualifications.data ?? []).map((row) => row.id),
  });
}
