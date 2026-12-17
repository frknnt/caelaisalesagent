"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import { routeKinds, type RouteKind } from "@/lib/qualification/types";
import { listCalendarSlots } from "@/lib/connectors/runtime/client";
import { SupabaseConnectorRepository } from "@/lib/connectors/runtime/repository";

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function value(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function target(formData: FormData) {
  const conversationId = value(formData, "conversationId");
  const version = Number(value(formData, "version"));
  if (
    !uuid.test(conversationId) ||
    !Number.isSafeInteger(version) ||
    version < 0
  )
    redirect("/app/inbox?error=INVALID_ACTION");
  return { conversationId, version };
}

function done(conversationId: string, notice: string): never {
  revalidatePath("/app/inbox");
  redirect(`/app/inbox?conversation=${conversationId}&notice=${notice}`);
}

function failed(conversationId: string, code: string): never {
  redirect(
    `/app/inbox?conversation=${conversationId}&error=${encodeURIComponent(code)}`,
  );
}

export async function takeOverConversation(formData: FormData) {
  await requireAuthorization("inbox:manage");
  const { conversationId, version } = target(formData);
  const reason = value(formData, "reason");
  const client = await createClient();
  const { error } = await client.rpc("inbox_takeover", {
    p_conversation_id: conversationId,
    p_expected_version: version,
    p_reason: reason,
    p_sla_minutes: 15,
  });
  if (error)
    failed(
      conversationId,
      error.code === "40001" ? "ASSIGNMENT_CONFLICT" : "TAKEOVER_FAILED",
    );
  done(conversationId, "taken-over");
}

export async function releaseConversation(formData: FormData) {
  await requireAuthorization("inbox:manage");
  const { conversationId, version } = target(formData);
  const { error } = await (
    await createClient()
  ).rpc("inbox_release_to_bot", {
    p_conversation_id: conversationId,
    p_expected_version: version,
  });
  if (error)
    failed(
      conversationId,
      error.code === "40001" ? "ASSIGNMENT_CONFLICT" : "RELEASE_FAILED",
    );
  done(conversationId, "released");
}

export async function closeConversation(formData: FormData) {
  await requireAuthorization("inbox:manage");
  const { conversationId, version } = target(formData);
  const { error } = await (
    await createClient()
  ).rpc("inbox_close_conversation", {
    p_conversation_id: conversationId,
    p_expected_version: version,
  });
  if (error)
    failed(
      conversationId,
      error.code === "40001" ? "ASSIGNMENT_CONFLICT" : "CLOSE_FAILED",
    );
  redirect("/app/inbox?notice=closed");
}

export async function sendRepresentativeReply(formData: FormData) {
  await requireAuthorization("inbox:manage");
  const { conversationId } = target(formData);
  const body = value(formData, "body");
  if (!body || body.length > 4000) failed(conversationId, "INVALID_REPLY");
  const { error } = await (
    await createClient()
  ).rpc("inbox_send_reply", {
    p_conversation_id: conversationId,
    p_body: body,
  });
  if (error) failed(conversationId, "REPLY_FAILED");
  done(conversationId, "reply-sent");
}

export async function assignConversationMember(
  conversationId: string,
  assigneeUserId: string | null,
): Promise<{
  ok: boolean;
  assignedTo?: string | null;
  error?: string;
}> {
  await requireAuthorization("inbox:manage");
  if (!uuid.test(conversationId)) {
    return { ok: false, error: "Geçersiz konuşma." };
  }
  if (assigneeUserId !== null && !uuid.test(assigneeUserId)) {
    return { ok: false, error: "Geçersiz ekip üyesi." };
  }
  const client = await createClient();
  const { data, error } = await client.rpc("inbox_assign_conversation", {
    p_conversation_id: conversationId,
    // Left out when null: the function's default (null) unassigns.
    ...(assigneeUserId === null ? {} : { p_assignee_user_id: assigneeUserId }),
  });
  if (error) {
    return {
      ok: false,
      error:
        error.code === "55000"
          ? "Kapalı konuşmaya atama yapılamaz."
          : error.code === "22023"
            ? "Bu kişi bu çalışma alanında konuşma devralamıyor."
            : "Atama güncellenemedi.",
    };
  }
  revalidatePath("/app/inbox");
  return { ok: true, assignedTo: data?.assigned_to ?? assigneeUserId };
}

export type ConversationPriorityLevel = "urgent" | "high" | "normal" | "low";

const PRIORITY_LEVELS: readonly ConversationPriorityLevel[] = [
  "urgent",
  "high",
  "normal",
  "low",
];

export async function setConversationPriority(
  conversationId: string,
  priority: string,
): Promise<{
  ok: boolean;
  priority?: ConversationPriorityLevel;
  error?: string;
}> {
  await requireAuthorization("inbox:manage");
  if (!uuid.test(conversationId)) {
    return { ok: false, error: "Geçersiz konuşma." };
  }
  if (!PRIORITY_LEVELS.includes(priority as ConversationPriorityLevel)) {
    return { ok: false, error: "Geçersiz öncelik seviyesi." };
  }
  const client = await createClient();
  const { error } = await client.rpc("inbox_set_priority", {
    p_conversation_id: conversationId,
    p_priority: priority,
  });
  if (error) {
    return { ok: false, error: "Öncelik güncellenemedi." };
  }
  revalidatePath("/app/inbox");
  return { ok: true, priority: priority as ConversationPriorityLevel };
}

export async function addConversationTag(
  conversationId: string,
  tag: string,
): Promise<{ ok: boolean; tags?: string[]; error?: string }> {
  await requireAuthorization("inbox:manage");
  if (!uuid.test(conversationId)) {
    return { ok: false, error: "Geçersiz konuşma." };
  }
  const cleaned = tag.trim().replace(/\s+/g, " ");
  if (cleaned.length < 1 || cleaned.length > 40) {
    return { ok: false, error: "Etiket 1 ile 40 karakter arasında olmalıdır." };
  }
  const client = await createClient();
  const { data, error } = await client.rpc("inbox_add_tag", {
    p_conversation_id: conversationId,
    p_tag: cleaned,
  });
  if (error) {
    return {
      ok: false,
      error:
        error.message === "tag_limit_reached"
          ? "En fazla 12 etiket eklenebilir."
          : "Etiket eklenemedi.",
    };
  }
  revalidatePath("/app/inbox");
  return { ok: true, tags: data ?? [] };
}

export async function removeConversationTag(
  conversationId: string,
  tag: string,
): Promise<{ ok: boolean; tags?: string[]; error?: string }> {
  await requireAuthorization("inbox:manage");
  if (!uuid.test(conversationId)) {
    return { ok: false, error: "Geçersiz konuşma." };
  }
  const client = await createClient();
  const { data, error } = await client.rpc("inbox_remove_tag", {
    p_conversation_id: conversationId,
    p_tag: tag,
  });
  if (error) {
    return { ok: false, error: "Etiket kaldırılamadı." };
  }
  revalidatePath("/app/inbox");
  return { ok: true, tags: data ?? [] };
}

export async function decideShadowReview(formData: FormData) {
  await requireAuthorization("inbox:manage");
  const reviewId = value(formData, "reviewId");
  const conversationId = value(formData, "conversationId");
  const action = value(formData, "decision");
  const finalBody = value(formData, "finalBody");
  const reason = value(formData, "reason");
  if (
    !uuid.test(reviewId) ||
    !uuid.test(conversationId) ||
    !["send", "edit_send", "reject"].includes(action) ||
    ![
      "accepted",
      "corrected",
      "tone",
      "unsafe",
      "unsupported",
      "irrelevant",
      "duplicate",
      "other",
    ].includes(reason) ||
    (action !== "reject" && (!finalBody || finalBody.length > 4000))
  )
    failed(conversationId, "INVALID_SHADOW_DECISION");
  const { error } = await (
    await createClient()
  ).rpc("decide_shadow_review", {
    p_review_id: reviewId,
    p_action: action,
    p_final_body: action === "reject" ? "" : finalBody,
    p_reason: reason,
  });
  if (error)
    failed(
      conversationId,
      error.code === "40001" ? "REVIEW_CONFLICT" : "REVIEW_DECISION_FAILED",
    );
  done(conversationId, `shadow-${action}`);
}

export async function addInternalNote(formData: FormData) {
  await requireAuthorization("inbox:manage");
  const { conversationId } = target(formData);
  const body = value(formData, "body");
  if (!body || body.length > 2000) failed(conversationId, "INVALID_NOTE");
  const { error } = await (
    await createClient()
  ).rpc("inbox_add_note", {
    p_conversation_id: conversationId,
    p_body: body,
  });
  if (error) failed(conversationId, "NOTE_FAILED");
  done(conversationId, "note-added");
}

export async function markConversationRead(formData: FormData) {
  await requireAuthorization("inbox:manage");
  const { conversationId } = target(formData);
  const { error } = await (
    await createClient()
  ).rpc("inbox_mark_read", {
    p_conversation_id: conversationId,
  });
  if (error) failed(conversationId, "MARK_READ_FAILED");
  done(conversationId, "read");
}

export async function selectLeadRoute(formData: FormData) {
  await requireAuthorization("inbox:manage");
  const qualificationId = value(formData, "qualificationId");
  const route = value(formData, "route") as RouteKind;
  if (!uuid.test(qualificationId) || !routeKinds.includes(route))
    redirect("/app/inbox?error=INVALID_ROUTE");
  const { data: qualification } = await (
    await createClient()
  )
    .from("lead_qualifications")
    .select("conversation_id")
    .eq("id", qualificationId)
    .maybeSingle();
  if (!qualification) redirect("/app/inbox?error=ROUTE_NOT_FOUND");
  const idempotencyKey = `${qualificationId}:${route}`;
  const { error } = await (
    await createClient()
  ).rpc("route_qualified_lead", {
    p_qualification_id: qualificationId,
    p_route: route,
    p_idempotency_key: idempotencyKey,
  });
  if (error) failed(qualification.conversation_id, "ROUTE_NOT_ALLOWED");
  done(qualification.conversation_id, `route-${route}`);
}

export async function retryConnectorJob(formData: FormData) {
  await requireAuthorization("inbox:manage");
  const jobId = value(formData, "jobId");
  const conversationId = value(formData, "conversationId");
  if (!uuid.test(jobId) || !uuid.test(conversationId))
    redirect("/app/inbox?error=INVALID_CONNECTOR_RETRY");
  const { error } = await (
    await createClient()
  ).rpc("retry_connector_job", { p_job_id: jobId });
  if (error) failed(conversationId, "CONNECTOR_RETRY_FAILED");
  done(conversationId, "connector-retry-queued");
}

export async function bookLeadAppointment(formData: FormData) {
  await requireAuthorization("inbox:manage");
  const qualificationId = value(formData, "qualificationId");
  const configId = value(formData, "configId");
  const slotId = value(formData, "slotId");
  const conversationId = value(formData, "conversationId");
  if (
    !uuid.test(qualificationId) ||
    !uuid.test(configId) ||
    !uuid.test(conversationId) ||
    !slotId ||
    slotId.length > 160
  )
    redirect("/app/inbox?error=INVALID_BOOKING");
  const runtime = await new SupabaseConnectorRepository().runtime(configId);
  if (!runtime) failed(conversationId, "CALENDAR_NOT_CONFIGURED");
  let slots;
  try {
    slots = await listCalendarSlots(runtime, qualificationId);
  } catch {
    failed(conversationId, "CALENDAR_UNAVAILABLE");
  }
  const slot = slots.find((item) => item.id === slotId);
  if (!slot) failed(conversationId, "SLOT_UNAVAILABLE");
  const { error } = await (
    await createClient()
  ).rpc("enqueue_calendar_booking", {
    p_qualification_id: qualificationId,
    p_connector_config_id: configId,
    p_slot_id: slot.id,
    p_starts_at: slot.startsAt,
    p_idempotency_key: `${qualificationId}:${configId}:${slot.id}`,
  });
  if (error) failed(conversationId, "BOOKING_QUEUE_FAILED");
  done(conversationId, "booking-queued");
}
