"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import { buildPilotSiteMetrics } from "@/lib/pilot/report";
import { loadPilotData } from "@/lib/pilot/repository";

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const text = (form: FormData, key: string) =>
  String(form.get(key) ?? "").trim();
const int = (form: FormData, key: string) => {
  const raw = text(form, key);
  return /^\d{1,9}$/.test(raw) ? Number(raw) : Number.NaN;
};
const done = (code: string): never => {
  revalidatePath("/app/pilot");
  return redirect(`/app/pilot?notice=${code}`);
};
const fail = (code: string): never =>
  redirect(`/app/pilot?error=${encodeURIComponent(code)}`);

export async function submitPilotRecord(formData: FormData) {
  const context = await requireAuthorization("content:read");
  const kind = text(formData, "kind");
  const pilotSiteId = text(formData, "pilotSiteId");
  const client = await createClient();
  const userId = context.user.id;
  if (kind !== "register" && !uuid.test(pilotSiteId)) fail("INVALID_INPUT");
  let error: { message: string } | null = null;

  if (kind === "register") {
    const siteId = text(formData, "siteId");
    if (!uuid.test(siteId)) fail("INVALID_INPUT");
    ({ error } = await client.rpc("register_pilot_site", {
      p_site_id: siteId,
      p_vertical: text(formData, "vertical"),
      p_evidence_kind: text(formData, "evidenceKind"),
      p_owner_id: userId,
    }));
  } else if (kind === "baseline") {
    ({ error } = await client.rpc("record_pilot_baseline", {
      p_pilot_site_id: pilotSiteId,
      p_period_start: text(formData, "periodStart"),
      p_period_end: text(formData, "periodEnd"),
      p_views: int(formData, "views"),
      p_starts: int(formData, "starts"),
      p_completions: int(formData, "completions"),
      p_qualified: int(formData, "qualified"),
    }));
  } else if (kind === "setup") {
    ({ error } = await client.rpc("record_pilot_setup", {
      p_pilot_site_id: pilotSiteId,
      p_started_at: new Date(text(formData, "startedAt")).toISOString(),
      p_completed_at: new Date(text(formData, "completedAt")).toISOString(),
    }));
  } else if (kind === "consent") {
    ({ error } = await client.rpc("record_pilot_consent", {
      p_pilot_site_id: pilotSiteId,
      p_purpose: text(formData, "purpose"),
      p_granted: text(formData, "granted") === "yes",
      p_text_version: text(formData, "textVersion"),
      p_source: text(formData, "source"),
    }));
  } else if (kind === "issue") {
    ({ error } = await client.rpc("open_pilot_issue", {
      p_pilot_site_id: pilotSiteId,
      p_category: text(formData, "category"),
      p_severity: text(formData, "severity"),
      p_title: text(formData, "title"),
      p_owner_id: userId,
    }));
  } else if (kind === "issue-status") {
    const issueId = text(formData, "issueId");
    if (!uuid.test(issueId)) fail("INVALID_INPUT");
    ({ error } = await client.rpc("update_pilot_issue", {
      p_issue_id: issueId,
      p_status: text(formData, "status"),
    }));
  } else if (kind === "interview") {
    ({ error } = await client.rpc("record_pilot_interview", {
      p_pilot_site_id: pilotSiteId,
      p_interviewed_on: text(formData, "interviewedOn"),
      p_paid_continuation: text(formData, "paidContinuation"),
      p_ease_score: int(formData, "easeScore"),
      p_top_blocker: (text(formData, "topBlocker") ||
        null) as unknown as string,
      p_notes: (text(formData, "notes") || null) as unknown as string,
    }));
  } else if (kind === "lead-flag") {
    const leadId = text(formData, "leadId");
    if (!uuid.test(leadId)) fail("INVALID_INPUT");
    ({ error } = await client.rpc("flag_pilot_lead", {
      p_pilot_site_id: pilotSiteId,
      p_lead_id: leadId,
      p_verdict: text(formData, "verdict"),
      p_sales_feedback: text(formData, "salesFeedback"),
      p_dossier_used: text(formData, "dossierUsed") === "yes",
    }));
  } else if (kind === "weekly-review") {
    const data = await loadPilotData({
      organizationId: context.activeMembership.organization_id,
      windowDays: 7,
    });
    const site = data.sites.find((s) => s.id === pilotSiteId);
    if (!site) fail("INVALID_INPUT");
    const metrics = buildPilotSiteMetrics({
      site: site!,
      events: data.events,
      flags: data.flags,
      issues: data.issues,
    });
    const monday = new Date();
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    ({ error } = await client.rpc("record_pilot_weekly_review", {
      p_pilot_site_id: pilotSiteId,
      p_week_start: monday.toISOString().slice(0, 10),
      p_summary: text(formData, "summary"),
      p_snapshot: { window: "last_7_days", ...metrics },
    }));
  } else fail("INVALID_INPUT");

  if (error) {
    const known = [
      "permission_denied",
      "interview_consent_required",
      "unknown_lead",
      "pilot_record_immutable",
    ].find((code) => error!.message.includes(code));
    fail(known ? known.toUpperCase() : "SAVE_FAILED");
  }
  return done(kind);
}
