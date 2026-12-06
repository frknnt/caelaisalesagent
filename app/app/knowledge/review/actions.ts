"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RISKS = new Set(["price_changed", "page_removed", "pii_detected"]);

/** Database error codes shown to the reviewer; anything else is generic. */
const KNOWN = new Set([
  "knowledge_risk_unacknowledged",
  "knowledge_high_risk_requires_admin",
  "knowledge_note_required",
  "knowledge_source_disabled",
  "knowledge_review_stale",
  "knowledge_candidate_stale",
  "knowledge_rollback_unavailable",
  "knowledge_review_transition_invalid",
  "knowledge_permission_denied",
  "knowledge_freshness_invalid",
]);

const value = (form: FormData, key: string) =>
  String(form.get(key) ?? "").trim();

const back = (siteId: string, notice: string): never =>
  redirect(
    `/app/knowledge/review?site=${encodeURIComponent(UUID.test(siteId) ? siteId : "")}&notice=${encodeURIComponent(notice)}`,
  );

function failure(error: { message?: string } | null) {
  const message = error?.message ?? "";
  return KNOWN.has(message) ? message : "action_failed";
}

async function decide(
  formData: FormData,
  run: (
    client: Awaited<ReturnType<typeof createClient>>,
    reviewId: string,
    note: string,
  ) => PromiseLike<{ error: { message?: string } | null }>,
  done: string,
) {
  await requireAuthorization("knowledge:manage");
  const siteId = value(formData, "siteId");
  const reviewId = value(formData, "reviewId");
  const note = value(formData, "note");
  if (!UUID.test(reviewId)) back(siteId, "invalid_input");
  const client = await createClient();
  const { error } = await run(client, reviewId, note);
  if (error) back(siteId, failure(error));
  revalidatePath("/app/knowledge/review");
  back(siteId, done);
}

export async function approveKnowledgeChange(formData: FormData) {
  const acknowledged = formData
    .getAll("risk")
    .map(String)
    .filter((risk) => RISKS.has(risk));
  await decide(
    formData,
    (client, reviewId, note) =>
      client.rpc("approve_knowledge_change", {
        p_review_id: reviewId,
        p_acknowledged_risks: acknowledged,
        p_note: note,
      }),
    "approved",
  );
}

export async function rejectKnowledgeChange(formData: FormData) {
  await decide(
    formData,
    (client, reviewId, note) =>
      client.rpc("reject_knowledge_change", {
        p_review_id: reviewId,
        p_note: note,
      }),
    "rejected",
  );
}

export async function rollbackKnowledgeChange(formData: FormData) {
  await decide(
    formData,
    (client, reviewId, note) =>
      client.rpc("rollback_knowledge_change", {
        p_review_id: reviewId,
        p_note: note,
      }),
    "rolled_back",
  );
}

export async function setKnowledgeFreshness(formData: FormData) {
  await requireAuthorization("knowledge:manage");
  const siteId = value(formData, "siteId");
  const sourceId = value(formData, "sourceId");
  const hours = Number(value(formData, "hours"));
  if (!UUID.test(sourceId) || !Number.isInteger(hours))
    back(siteId, "invalid_input");
  const client = await createClient();
  const { error } = await client.rpc("set_knowledge_source_freshness", {
    p_source_id: sourceId,
    p_ttl_hours: hours,
  });
  if (error) back(siteId, failure(error));
  revalidatePath("/app/knowledge/review");
  back(siteId, "schedule_saved");
}

export async function requestApprovedRecrawl(formData: FormData) {
  await requireAuthorization("knowledge:manage");
  const siteId = value(formData, "siteId");
  const sourceId = value(formData, "sourceId");
  if (!UUID.test(sourceId)) back(siteId, "invalid_input");
  const client = await createClient();
  const { error } = await client.rpc("request_knowledge_reindex", {
    p_source_id: sourceId,
  });
  if (error) back(siteId, "recrawl_failed");
  revalidatePath("/app/knowledge/review");
  back(siteId, "recrawl_queued");
}
