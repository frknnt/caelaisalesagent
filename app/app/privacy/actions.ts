"use server";

import { revalidatePath } from "next/cache";

import { requireAuthorization } from "@/lib/auth/guard";
import {
  createExportToken,
  exportLinkExpiry,
} from "@/lib/privacy/export-token";
import { eraseDataSubject } from "@/lib/privacy/repository";
import {
  REJECTION_REASONS,
  REQUEST_KINDS,
  DEFAULT_RETENTION,
  RETENTION_FIELDS,
  SUPPORT_REASONS,
  VERIFICATION_METHODS,
  privacyErrorMessage,
} from "@/lib/privacy/types";
import { createClient } from "@/lib/supabase/server";

export type PrivacyActionState = {
  status: "idle" | "success" | "error";
  message: string;
  link?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const text = (formData: FormData, key: string) =>
  String(formData.get(key) ?? "").trim();

const oneOf = <T extends string>(values: readonly T[], value: string) =>
  (values as readonly string[]).includes(value) ? (value as T) : null;

const fail = (message: string): PrivacyActionState => ({
  status: "error",
  message,
});

async function officer() {
  const context = await requireAuthorization("privacy:manage");
  return context.activeMembership.organization_id;
}

async function run(
  work: () => Promise<PrivacyActionState>,
): Promise<PrivacyActionState> {
  try {
    const state = await work();
    revalidatePath("/app/privacy");
    return state;
  } catch (error) {
    return fail(privacyErrorMessage(error));
  }
}

export async function createRequestAction(
  _state: PrivacyActionState,
  formData: FormData,
) {
  const kind = oneOf(REQUEST_KINDS, text(formData, "kind"));
  const contact = text(formData, "contact");
  const conversationId = text(formData, "conversationId");
  if (!kind) return fail("Bir talep türü seçin.");
  if (!contact && !conversationId)
    return fail(
      "Talep sahibinin e-posta adresini, telefonunu veya konuşma kimliğini girin.",
    );
  if (contact.length > 254) return fail("İletişim bilgisi çok uzun.");
  if (conversationId && !UUID.test(conversationId))
    return fail("Konuşma kimliği geçersiz.");
  return run(async () => {
    const organizationId = await officer();
    const client = await createClient();
    const { error } = await client.rpc("create_data_subject_request", {
      p_organization_id: organizationId,
      p_kind: kind,
      ...(contact ? { p_contact: contact } : {}),
      ...(conversationId ? { p_conversation_id: conversationId } : {}),
    });
    if (error) throw error;
    return {
      status: "success",
      message:
        "Talep 30 günlük süreyle kaydedildi. İşlem yapmadan önce talep sahibini doğrulayın.",
    };
  });
}

export async function verifyRequestAction(
  _state: PrivacyActionState,
  formData: FormData,
) {
  const requestId = text(formData, "requestId");
  const method = oneOf(VERIFICATION_METHODS, text(formData, "method"));
  if (!UUID.test(requestId) || !method)
    return fail("Bir doğrulama yöntemi seçin.");
  return run(async () => {
    await officer();
    const client = await createClient();
    const { error } = await client.rpc("verify_data_subject_request", {
      p_request_id: requestId,
      p_method: method,
    });
    if (error) throw error;
    return { status: "success", message: "Kimlik doğrulaması kaydedildi." };
  });
}

export async function rejectRequestAction(
  _state: PrivacyActionState,
  formData: FormData,
) {
  const requestId = text(formData, "requestId");
  const reason = oneOf(REJECTION_REASONS, text(formData, "reason"));
  if (!UUID.test(requestId) || !reason) return fail("Bir ret nedeni seçin.");
  return run(async () => {
    await officer();
    const client = await createClient();
    const { error } = await client.rpc("reject_data_subject_request", {
      p_request_id: requestId,
      p_reason: reason,
    });
    if (error) throw error;
    return {
      status: "success",
      message: "Talep gerekçesiyle birlikte reddedildi.",
    };
  });
}

export async function completeErasureAction(
  _state: PrivacyActionState,
  formData: FormData,
) {
  const requestId = text(formData, "requestId");
  if (!UUID.test(requestId)) return fail("Talep geçersiz.");
  if (text(formData, "confirm") !== "ERASE")
    return fail("Kalıcı silmeyi onaylamak için ERASE yazın.");
  return run(async () => {
    await officer();
    const { files } = await eraseDataSubject(requestId);
    return {
      status: "success",
      message: `Silme tamamlandı. Saklanan ${files} dosya kaldırıldı; kanıt kaydında yalnızca sayılar tutuluyor.`,
    };
  });
}

export async function createExportLinkAction(
  _state: PrivacyActionState,
  formData: FormData,
) {
  const requestId = text(formData, "requestId");
  const days = Number(text(formData, "days"));
  if (!UUID.test(requestId)) return fail("Talep geçersiz.");
  let expiresAt: Date;
  try {
    expiresAt = exportLinkExpiry(days);
  } catch {
    return fail("A download link can be valid for 1 to 7 days.");
  }
  return run(async () => {
    await officer();
    const { token, tokenHash } = createExportToken();
    const client = await createClient();
    const { error } = await client.rpc("create_data_subject_export_link", {
      p_request_id: requestId,
      p_token_hash: tokenHash,
      p_expires_at: expiresAt.toISOString(),
    });
    if (error) throw error;
    return {
      status: "success",
      message:
        "Bu bağlantıyı yalnızca doğrulanmış talep sahibiyle paylaşın. Bağlantı yalnızca bir kez gösterilir.",
      // The token sits in the fragment, which browsers never send to a server.
      link: `/privacy-export#${token}`,
    };
  });
}

export async function revokeExportLinkAction(
  _state: PrivacyActionState,
  formData: FormData,
) {
  const linkId = text(formData, "linkId");
  if (!UUID.test(linkId)) return fail("Bağlantı geçersiz.");
  return run(async () => {
    await officer();
    const client = await createClient();
    const { error } = await client.rpc("revoke_data_subject_export_link", {
      p_link_id: linkId,
    });
    if (error) throw error;
    return { status: "success", message: "İndirme bağlantısı iptal edildi." };
  });
}

export async function saveRetentionAction(
  _state: PrivacyActionState,
  formData: FormData,
) {
  const values = { ...DEFAULT_RETENTION };
  for (const field of RETENTION_FIELDS) {
    const value = Number(text(formData, field.key));
    if (!Number.isInteger(value) || value < field.min || value > field.max)
      return fail(
        `${field.label} ${field.min}–${field.max} gün arasında olmalıdır.`,
      );
    values[field.key] = value;
  }
  return run(async () => {
    const organizationId = await officer();
    const client = await createClient();
    const { error } = await client.rpc("set_retention_policy", {
      p_organization_id: organizationId,
      p_conversation_days: values.conversation_days,
      p_inactive_visitor_days: values.inactive_visitor_days,
      p_analytics_event_days: values.analytics_event_days,
      p_widget_session_days: values.widget_session_days,
      p_audit_event_days: values.audit_event_days,
      p_request_record_days: values.request_record_days,
    });
    if (error) throw error;
    return {
      status: "success",
      message:
        "Saklama politikası kaydedildi. Bir sonraki günlük çalışma bunu uygulayacak.",
    };
  });
}

export async function grantSupportAction(
  _state: PrivacyActionState,
  formData: FormData,
) {
  const supportUserId = text(formData, "supportUserId");
  const reason = oneOf(SUPPORT_REASONS, text(formData, "reason"));
  const hours = Number(text(formData, "hours"));
  if (!UUID.test(supportUserId))
    return fail("Destek kullanıcısının kimliğini girin.");
  if (!reason) return fail("Bir neden seçin.");
  if (!Number.isInteger(hours) || hours < 1 || hours > 72)
    return fail("Destek erişimi 1–72 saat sürmelidir.");
  return run(async () => {
    const organizationId = await officer();
    const client = await createClient();
    const { error } = await client.rpc("grant_support_access", {
      p_organization_id: organizationId,
      p_support_user_id: supportUserId,
      p_reason: reason,
      p_hours: hours,
    });
    if (error) throw error;
    return {
      status: "success",
      message: "Destek erişimi verildi. Her okuma denetim günlüğüne yazılır.",
    };
  });
}

export async function revokeSupportAction(
  _state: PrivacyActionState,
  formData: FormData,
) {
  const grantId = text(formData, "grantId");
  if (!UUID.test(grantId)) return fail("Erişim izni geçersiz.");
  return run(async () => {
    await officer();
    const client = await createClient();
    const { error } = await client.rpc("revoke_support_access", {
      p_grant_id: grantId,
    });
    if (error) throw error;
    return { status: "success", message: "Destek erişimi iptal edildi." };
  });
}
