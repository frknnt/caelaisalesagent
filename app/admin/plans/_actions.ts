"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requirePlatformSection } from "@/lib/platform/guard";
import {
  parseAddon,
  parseAddonCap,
  parseJustification,
  parsePlan,
  parsePlanLimits,
  parsePrice,
  platformErrorMessage,
  type FieldErrors,
} from "@/lib/platform/validation";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/db/database.types";

import type { ActionResult } from "../_components/ActionForm";

// SQL null where the generated types only know non-null arguments.
const sqlNull = <T>(value: T | null) => value as T;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const firstError = (errors: FieldErrors): ActionResult => ({
  ok: false,
  message:
    Object.values(errors).find(Boolean) ?? "Form değerlerini kontrol edin.",
});

function refreshPlans(planId?: string) {
  revalidatePath("/admin/plans");
  if (planId) revalidatePath(`/admin/plans/${planId}`);
  // The public catalog feeds these pages.
  revalidatePath("/pricing");
  revalidatePath("/app/plans");
}

async function savePlan(form: FormData) {
  await requirePlatformSection("plans", "/admin/plans");
  const parsed = parsePlan(form);
  if (!parsed.ok) return { result: firstError(parsed.errors), planId: null };
  const input = parsed.value;
  const client = await createClient();
  const { error } = await client.rpc("platform_save_plan", {
    p_plan_id: input.planId,
    p_name: input.name,
    p_audience: input.audience,
    p_description: input.description,
    p_features: input.features,
    p_visibility: input.visibility,
    p_recommended: input.recommended,
    p_sort_order: input.sortOrder,
    // No free trial is offered: plans are assigned by staff.
    p_trial_days: sqlNull<number>(null),
    p_active: input.active,
    p_reason_code: input.reasonCode,
    p_justification: input.justification,
  });
  if (error)
    return {
      result: { ok: false, message: platformErrorMessage(error.message) },
      planId: null,
    };
  refreshPlans(input.planId);
  return {
    result: { ok: true, message: "Plan kaydedildi ve işlem kaydına yazıldı." },
    planId: input.planId,
  };
}

export async function createPlanAction(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  const { result, planId } = await savePlan(form);
  if (planId) redirect(`/admin/plans/${planId}?created=1`);
  return result;
}

export async function updatePlanAction(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  return (await savePlan(form)).result;
}

export async function setPlanPriceAction(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  await requirePlatformSection("plans", "/admin/plans");
  const parsed = parsePrice(form);
  if (!parsed.ok) return firstError(parsed.errors);
  const input = parsed.value;
  const client = await createClient();
  const { error } = await client.rpc("platform_set_plan_price", {
    p_plan_id: input.planId,
    p_monthly_kurus: input.monthlyKurus,
    p_annual_kurus: sqlNull(input.annualKurus),
    p_reason_code: input.reasonCode,
    p_justification: input.justification,
  });
  if (error) return { ok: false, message: platformErrorMessage(error.message) };
  refreshPlans(input.planId);
  return {
    ok: true,
    message:
      "Yeni fiyat kaydedildi. Mevcut müşteriler kilitli fiyatlarında kalır.",
  };
}

export async function setPlanLimitsAction(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  await requirePlatformSection("plans", "/admin/plans");
  const parsed = parsePlanLimits(form);
  if (!parsed.ok) return firstError(parsed.errors);
  const input = parsed.value;
  const client = await createClient();
  const { data, error } = await client.rpc("platform_set_plan_limits", {
    p_plan_id: input.planId,
    p_limits: input.limits as unknown as Json,
    p_reason_code: input.reasonCode,
    p_justification: input.justification,
  });
  if (error) return { ok: false, message: platformErrorMessage(error.message) };
  refreshPlans(input.planId);
  return {
    ok: true,
    message: `Limitler kaydedildi; ${Number(data ?? 0)} müşteriye uygulandı.`,
  };
}

export async function saveAddonAction(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  await requirePlatformSection("addons", "/admin/addons");
  const parsed = parseAddon(form);
  if (!parsed.ok) return firstError(parsed.errors);
  const input = parsed.value;
  const client = await createClient();
  const { error } = await client.rpc("platform_save_addon", {
    p_key: input.key,
    p_title: input.title,
    p_detail: input.detail,
    p_metric: input.metric,
    p_quantity: input.quantity,
    p_price_kurus: input.priceKurus,
    p_active: input.active,
    p_sort_order: input.sortOrder,
    p_reason_code: input.reasonCode,
    p_justification: input.justification,
  });
  if (error) return { ok: false, message: platformErrorMessage(error.message) };
  revalidatePath("/admin/addons");
  revalidatePath("/pricing");
  revalidatePath("/app/plans");
  return { ok: true, message: "Ek paket kaydedildi." };
}

export async function setAddonCapAction(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  await requirePlatformSection("addons", "/admin/addons");
  const parsed = parseAddonCap(form);
  if (!parsed.ok) return firstError(parsed.errors);
  const client = await createClient();
  const { error } = await client.rpc("platform_set_addon_cap", {
    p_cap: parsed.value.cap,
    p_reason_code: parsed.value.reasonCode,
    p_justification: parsed.value.justification,
  });
  if (error) return { ok: false, message: platformErrorMessage(error.message) };
  revalidatePath("/admin/addons");
  return { ok: true, message: "Aylık üst sınır güncellendi." };
}

export async function decideAddonAction(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  await requirePlatformSection("addons", "/admin/addons");
  const purchaseId = String(form.get("purchaseId") ?? "");
  const decision = String(form.get("decision") ?? "");
  if (!UUID.test(purchaseId) || !["approve", "reject"].includes(decision))
    return { ok: false, message: "Onayla veya reddet seçin." };
  const reason = parseJustification(form);
  if (!reason.ok) return firstError(reason.errors);
  const client = await createClient();
  const { error } = await client.rpc("platform_decide_addon_purchase", {
    p_purchase_id: purchaseId,
    p_decision: decision,
    p_reason_code: reason.value.reasonCode,
    p_justification: reason.value.justification,
  });
  if (error) return { ok: false, message: platformErrorMessage(error.message) };
  revalidatePath("/admin/addons");
  return {
    ok: true,
    message:
      decision === "approve"
        ? "Onaylandı; limit bu dönem için açıldı."
        : "Reddedildi; limit açılmadı.",
  };
}

export async function invoiceAddonAction(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  await requirePlatformSection("addons", "/admin/addons");
  const purchaseId = String(form.get("purchaseId") ?? "");
  if (!UUID.test(purchaseId)) return { ok: false, message: "Alım bulunamadı." };
  const reason = parseJustification(form);
  if (!reason.ok) return firstError(reason.errors);
  const client = await createClient();
  const { error } = await client.rpc("platform_mark_addon_invoiced", {
    p_purchase_id: purchaseId,
    p_reason_code: reason.value.reasonCode,
    p_justification: reason.value.justification,
  });
  if (error) return { ok: false, message: platformErrorMessage(error.message) };
  revalidatePath("/admin/addons");
  return { ok: true, message: "Faturalandı olarak işaretlendi." };
}
