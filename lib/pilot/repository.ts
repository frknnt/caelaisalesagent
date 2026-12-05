import "server-only";

import type { AnalyticsEvent } from "@/lib/analytics/types";
import { createClient } from "@/lib/supabase/server";
import type {
  PilotInterviewRecord,
  PilotIssueRecord,
  PilotLeadFlagRecord,
  PilotSiteRecord,
} from "./report";

export type PilotData = {
  sites: PilotSiteRecord[];
  siteNames: Map<string, string>;
  issues: PilotIssueRecord[];
  interviews: PilotInterviewRecord[];
  flags: PilotLeadFlagRecord[];
  events: AnalyticsEvent[];
  consents: {
    pilotSiteId: string;
    purpose: string;
    granted: boolean;
    textVersion: string;
    recordedAt: string;
  }[];
  reviews: { pilotSiteId: string; weekStart: string }[];
  availableSites: { id: string; name: string }[];
};

/** Reads through the caller's session, so tenant RLS decides every row. */
export async function loadPilotData(input: {
  organizationId: string;
  windowDays: number | null;
}): Promise<PilotData> {
  const client = await createClient();
  const org = input.organizationId;
  const [sites, issues, interviews, flags, consents, reviews, allSites] =
    await Promise.all([
      client
        .from("pilot_sites")
        .select("*")
        .eq("organization_id", org)
        .order("created_at"),
      client
        .from("pilot_issues")
        .select("pilot_site_id,category,severity,status")
        .eq("organization_id", org),
      client
        .from("pilot_interviews")
        .select("pilot_site_id,interviewed_on,paid_continuation")
        .eq("organization_id", org),
      client
        .from("pilot_lead_flags")
        .select("pilot_site_id,lead_id,verdict,dossier_used")
        .eq("organization_id", org),
      client
        .from("pilot_consents")
        .select("pilot_site_id,purpose,granted,text_version,recorded_at")
        .eq("organization_id", org)
        .order("recorded_at"),
      client
        .from("pilot_weekly_reviews")
        .select("pilot_site_id,week_start")
        .eq("organization_id", org),
      client.from("sites").select("id,name").eq("organization_id", org),
    ]);
  for (const result of [
    sites,
    issues,
    interviews,
    flags,
    consents,
    reviews,
    allSites,
  ])
    if (result.error) throw result.error;
  const pilotSiteIds = (sites.data ?? []).map((s) => s.site_id);
  let events: AnalyticsEvent[] = [];
  if (pilotSiteIds.length) {
    let query = client
      .from("analytics_events")
      .select(
        "id,organization_id,site_id,event_type,session_id,lead_id,surface,campaign,field_key,properties,occurred_at",
      )
      .eq("organization_id", org)
      .in("site_id", pilotSiteIds)
      .order("occurred_at", { ascending: true })
      .limit(10000);
    if (input.windowDays)
      query = query.gte(
        "occurred_at",
        new Date(Date.now() - input.windowDays * 86_400_000).toISOString(),
      );
    const { data, error } = await query;
    if (error) throw error;
    events = (data ?? []).map((row) => ({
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
  }
  const registered = new Set(pilotSiteIds);
  return {
    sites: (sites.data ?? []).map((s) => ({
      id: s.id,
      siteId: s.site_id,
      vertical: s.vertical,
      evidenceKind: s.evidence_kind as PilotSiteRecord["evidenceKind"],
      ownerId: s.owner_id,
      status: s.status,
      setupStartedAt: s.setup_started_at,
      setupCompletedAt: s.setup_completed_at,
      baseline:
        s.baseline_form_views === null
          ? null
          : {
              views: s.baseline_form_views,
              starts: s.baseline_form_starts ?? 0,
              completions: s.baseline_form_completions ?? 0,
              qualified: s.baseline_qualified_leads ?? 0,
            },
    })),
    siteNames: new Map((allSites.data ?? []).map((s) => [s.id, s.name])),
    issues: (issues.data ?? []).map((i) => ({
      pilotSiteId: i.pilot_site_id,
      category: i.category,
      severity: i.severity,
      status: i.status,
    })),
    interviews: (interviews.data ?? []).map((i) => ({
      pilotSiteId: i.pilot_site_id,
      interviewedOn: i.interviewed_on,
      paidContinuation: i.paid_continuation,
    })),
    flags: (flags.data ?? []).map((f) => ({
      pilotSiteId: f.pilot_site_id,
      leadId: f.lead_id,
      verdict: f.verdict,
      dossierUsed: f.dossier_used,
    })),
    events,
    consents: (consents.data ?? []).map((c) => ({
      pilotSiteId: c.pilot_site_id,
      purpose: c.purpose,
      granted: c.granted,
      textVersion: c.text_version,
      recordedAt: c.recorded_at,
    })),
    reviews: (reviews.data ?? []).map((r) => ({
      pilotSiteId: r.pilot_site_id,
      weekStart: r.week_start,
    })),
    availableSites: (allSites.data ?? [])
      .filter((s) => !registered.has(s.id))
      .map((s) => ({ id: s.id, name: s.name })),
  };
}
