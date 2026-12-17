"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { readRuntimeConfig } from "@/lib/env";
import { requirePlatformSection } from "@/lib/platform/guard";
import {
  parseJustification,
  parseOverride,
  pilotStatuses,
  platformErrorMessage,
  entitlementMetrics,
  type FieldErrors,
} from "@/lib/platform/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import type { ActionResult } from "./_components/ActionForm";

// SQL null for "keep the plan value"; the generated types only know non-null.
const sqlNull = <T>(value: T | null) => value as T;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
};
const firstError = (errors: FieldErrors): ActionResult => ({
  ok: false,
  message:
    Object.values(errors).find(Boolean) ?? "Form değerlerini kontrol edin.",
});
const invalid: ActionResult = {
  ok: false,
  message: "Form değerlerini kontrol edin.",
};

export async function changePlanAction(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  await requirePlatformSection("customers");
  const organizationId = text(form, "organizationId");
  const planId = text(form, "planId");
  if (!UUID.test(organizationId) || !/^[a-z][a-z0-9_-]{1,39}$/.test(planId))
    return invalid;
  const reason = parseJustification(form);
  if (!reason.ok) return firstError(reason.errors);
  const client = await createClient();
  const { error } = await client.rpc("platform_change_plan", {
    p_organization_id: organizationId,
    p_plan_id: planId,
    p_reason_code: reason.value.reasonCode,
    p_justification: reason.value.justification,
  });
  if (error) return { ok: false, message: platformErrorMessage(error.message) };
  revalidatePath(`/admin/customers/${organizationId}`);
  return { ok: true, message: "Plan değiştirildi ve işlem kaydına yazıldı." };
}

/**
 * Opens a customer: the organization (plan pending) and an owner invitation.
 * A new address gets the sign-up e-mail; an existing account gets no mail
 * from Supabase, so the detail page shows the link to forward by hand.
 */
export async function createCustomerAction(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  await requirePlatformSection("customers", "/admin/customers");
  const name = text(form, "name");
  const slug = text(form, "slug").toLowerCase();
  const email = text(form, "ownerEmail").toLowerCase();
  if (name.length < 2 || name.length > 120)
    return { ok: false, message: "Müşteri adını 2-120 karakterle yazın." };
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 60)
    return {
      ok: false,
      message:
        "Kısa ad yalnız küçük harf, rakam ve tire içerebilir (ör. acme-ltd).",
    };
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    return { ok: false, message: "Sahibin e-posta adresini kontrol edin." };
  const reason = parseJustification(form);
  if (!reason.ok) return firstError(reason.errors);
  const runtime = readRuntimeConfig(
    process.env,
    process.env.NODE_ENV === "production" ? "production" : "development",
  );
  if (!runtime.ok)
    return { ok: false, message: "Davet bağlantısı oluşturulamadı." };

  const client = await createClient();
  const { data, error } = await client.rpc("platform_create_customer", {
    p_name: name,
    p_slug: slug,
    p_owner_email: email,
    p_reason_code: reason.value.reasonCode,
    p_justification: reason.value.justification,
  });
  if (error || !data)
    return { ok: false, message: platformErrorMessage(error?.message) };
  const created = data as { organization_id: string; invitation_id: string };
  const { error: mailError } =
    await createAdminClient().auth.admin.inviteUserByEmail(email, {
      redirectTo: `${runtime.value.appBaseUrl}/invite/${created.invitation_id}`,
    });
  revalidatePath("/admin/customers");
  redirect(
    `/admin/customers/${created.organization_id}?created=${mailError ? "manual" : "mailed"}&invite=${created.invitation_id}`,
  );
}

/** Assigns the plan of a pending customer and turns live replies on. */
export async function activateSubscriptionAction(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  await requirePlatformSection("customers");
  const organizationId = text(form, "organizationId");
  const planId = text(form, "planId");
  if (!UUID.test(organizationId) || !/^[a-z][a-z0-9_-]{1,39}$/.test(planId))
    return invalid;
  const reason = parseJustification(form);
  if (!reason.ok) return firstError(reason.errors);
  const client = await createClient();
  const { error } = await client.rpc("platform_activate_subscription", {
    p_organization_id: organizationId,
    p_plan_id: planId,
    p_reason_code: reason.value.reasonCode,
    p_justification: reason.value.justification,
  });
  if (error) return { ok: false, message: platformErrorMessage(error.message) };
  revalidatePath(`/admin/customers/${organizationId}`);
  revalidatePath("/admin/customers");
  return {
    ok: true,
    message: "Plan atandı; temsilci artık sitede canlı yanıt verir.",
  };
}

/** Approve (assigns the plan, activating a pending account) or decline. */
export async function decidePlanRequestAction(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  await requirePlatformSection("customers");
  const organizationId = text(form, "organizationId");
  const requestId = text(form, "requestId");
  const decision = text(form, "decision");
  if (
    !UUID.test(organizationId) ||
    !UUID.test(requestId) ||
    !["approve", "decline"].includes(decision)
  )
    return { ok: false, message: "Onayla veya reddet seçin." };
  const reason = parseJustification(form);
  if (!reason.ok) return firstError(reason.errors);
  const client = await createClient();
  const { error } = await client.rpc("platform_decide_plan_request", {
    p_request_id: requestId,
    p_decision: decision,
    p_reason_code: reason.value.reasonCode,
    p_justification: reason.value.justification,
  });
  if (error) return { ok: false, message: platformErrorMessage(error.message) };
  revalidatePath(`/admin/customers/${organizationId}`);
  revalidatePath("/admin/customers");
  revalidatePath("/admin");
  return {
    ok: true,
    message:
      decision === "approve"
        ? "Talep onaylandı; plan müşteriye atandı."
        : "Talep reddedildi; plan değişmedi.",
  };
}

export async function setOverrideAction(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  await requirePlatformSection("customers");
  const organizationId = text(form, "organizationId");
  if (!UUID.test(organizationId)) return invalid;
  const parsed = parseOverride(form);
  if (!parsed.ok) return firstError(parsed.errors);
  const value = parsed.value;
  const client = await createClient();
  const { error } = await client.rpc("platform_set_entitlement_override", {
    p_organization_id: organizationId,
    p_metric: value.metric,
    p_soft_limit: sqlNull(value.softLimit),
    p_hard_limit: sqlNull(value.hardLimit),
    p_grace_amount: sqlNull(value.graceAmount),
    p_expires_at: sqlNull(value.expiresAt),
    p_reason_code: value.reasonCode,
    p_justification: value.justification,
  });
  if (error) return { ok: false, message: platformErrorMessage(error.message) };
  revalidatePath(`/admin/customers/${organizationId}`);
  return {
    ok: true,
    message: `${entitlementMetrics[value.metric]} limiti güncellendi ve işlem kaydına yazıldı.`,
  };
}

export async function revokeOverrideAction(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  await requirePlatformSection("customers");
  const organizationId = text(form, "organizationId");
  const metric = text(form, "metric");
  if (!UUID.test(organizationId) || !(metric in entitlementMetrics))
    return invalid;
  const reason = parseJustification(form);
  if (!reason.ok) return firstError(reason.errors);
  const client = await createClient();
  const { error } = await client.rpc("platform_revoke_entitlement_override", {
    p_organization_id: organizationId,
    p_metric: metric,
    p_reason_code: reason.value.reasonCode,
    p_justification: reason.value.justification,
  });
  if (error) return { ok: false, message: platformErrorMessage(error.message) };
  revalidatePath(`/admin/customers/${organizationId}`);
  return {
    ok: true,
    message: "Limit değişikliği kaldırıldı; plan limiti geçerli.",
  };
}

export async function setPilotStatusAction(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  await requirePlatformSection("pilot", "/admin/pilot");
  const pilotSiteId = text(form, "pilotSiteId");
  const status = text(form, "status");
  if (!UUID.test(pilotSiteId) || !(status in pilotStatuses)) return invalid;
  const reason = parseJustification(form);
  if (!reason.ok) return firstError(reason.errors);
  const client = await createClient();
  const { error } = await client.rpc("platform_set_pilot_status", {
    p_pilot_site_id: pilotSiteId,
    p_status: status,
    p_reason_code: reason.value.reasonCode,
    p_justification: reason.value.justification,
  });
  if (error) return { ok: false, message: platformErrorMessage(error.message) };
  revalidatePath("/admin/pilot");
  return { ok: true, message: "Pilot durumu güncellendi." };
}

export async function reviewTemplateAction(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  await requirePlatformSection("marketplace", "/admin/marketplace");
  const versionId = text(form, "versionId");
  const decision = text(form, "decision");
  if (!UUID.test(versionId) || !["approved", "rejected"].includes(decision))
    return invalid;
  const reason = parseJustification(form);
  if (!reason.ok) return firstError(reason.errors);
  const client = await createClient();
  const { error } = await client.rpc("platform_review_template", {
    p_version_id: versionId,
    p_decision: decision,
    p_reason_code: reason.value.reasonCode,
    p_justification: reason.value.justification,
  });
  if (error) return { ok: false, message: platformErrorMessage(error.message) };
  revalidatePath("/admin/marketplace");
  return {
    ok: true,
    message:
      decision === "approved"
        ? "Şablon onaylandı ve yayına alındı."
        : "Şablon reddedildi.",
  };
}

export async function endSupportGrantAction(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  await requirePlatformSection("support", "/admin/support");
  const grantId = text(form, "grantId");
  if (!UUID.test(grantId)) return invalid;
  const reason = parseJustification(form);
  if (!reason.ok) return firstError(reason.errors);
  const client = await createClient();
  const { error } = await client.rpc("platform_end_support_grant", {
    p_grant_id: grantId,
    p_reason_code: reason.value.reasonCode,
    p_justification: reason.value.justification,
  });
  if (error) return { ok: false, message: platformErrorMessage(error.message) };
  revalidatePath("/admin/support");
  return { ok: true, message: "Destek erişimi sona erdirildi." };
}
