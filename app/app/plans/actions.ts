"use server";

import { revalidatePath } from "next/cache";

import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

export type AddonPurchaseResult =
  | { ok: true; status: "active" | "pending"; message: string }
  | { ok: false; message: string }
  | null;

const KEY = /^[a-z][a-z0-9_]{1,39}$/;

const errors: Record<string, string> = {
  addon_price_changed:
    "Bu paketin fiyatı az önce değişti. Sayfayı yenileyip yeni fiyatı onaylayın.",
  addon_not_available: "Bu ek paket şu an satışta değil.",
  billing_access_denied:
    "Ek paketi yalnız hesap sahibi veya yönetici açabilir.",
  billing_subscription_inactive: "Aboneliğiniz etkin değil; ek paket açılamaz.",
};

/**
 * Buys one add-on for the current billing period. The client sends the price
 * it showed; the database refuses a stale price, checks the role again and
 * decides whether the purchase opens now or waits for Cael.
 */
export async function purchaseAddonAction(
  _state: AddonPurchaseResult,
  form: FormData,
): Promise<AddonPurchaseResult> {
  let context;
  try {
    context = await requireAuthorization("organization:update");
  } catch (error) {
    if (error instanceof AuthorizationError)
      return { ok: false, message: errors.billing_access_denied! };
    throw error;
  }
  const addonKey = String(form.get("addonKey") ?? "");
  const price = Number(form.get("confirmedPriceKurus"));
  if (!KEY.test(addonKey) || !Number.isSafeInteger(price) || price < 0)
    return { ok: false, message: "Ek paket bulunamadı." };
  if (form.get("confirmed") !== "on")
    return { ok: false, message: "Fiyatı onaylamak için kutuyu işaretleyin." };

  const client = await createClient();
  const { data, error } = await client.rpc("purchase_addon", {
    p_organization_id: context.activeMembership.organization_id,
    p_addon_key: addonKey,
    p_confirmed_price_kurus: price,
  });
  if (error)
    return {
      ok: false,
      message:
        errors[error.message] ??
        "Ek paket açılamadı. Biraz sonra tekrar deneyin.",
    };
  const status =
    (data as { status?: string } | null)?.status === "pending"
      ? "pending"
      : "active";
  revalidatePath("/app/plans");
  revalidatePath("/app/billing");
  return status === "active"
    ? {
        ok: true,
        status,
        message: "Ek paket açıldı; bu dönem için limitiniz arttı.",
      }
    : {
        ok: true,
        status,
        message:
          "Bu dönemki anlık alım sınırını aştınız. Talebiniz Cael onayına gönderildi; onaylanınca limit açılır.",
      };
}

export type PlanRequestResult =
  { ok: true; message: string } | { ok: false; message: string } | null;

const planRequestErrors: Record<string, string> = {
  billing_access_denied:
    "Plan talebini yalnız hesap sahibi veya yönetici gönderebilir.",
  plan_not_available: "Bu plan şu an talep edilemiyor.",
  plan_unchanged: "Zaten bu plandasınız.",
  plan_request_note_too_long: "Not en fazla 500 karakter olabilir.",
};

/**
 * Asks Cael for a published plan. Nothing changes until staff approve; the
 * database checks the role and the plan again and keeps one open request.
 */
export async function requestPlanAction(
  _state: PlanRequestResult,
  form: FormData,
): Promise<PlanRequestResult> {
  let context;
  try {
    context = await requireAuthorization("organization:update");
  } catch (error) {
    if (error instanceof AuthorizationError)
      return { ok: false, message: planRequestErrors.billing_access_denied! };
    throw error;
  }
  const planId = String(form.get("planId") ?? "");
  if (!/^[a-z][a-z0-9_-]{1,39}$/.test(planId))
    return { ok: false, message: planRequestErrors.plan_not_available! };
  const note = String(form.get("note") ?? "").trim();
  if (note.length > 500)
    return {
      ok: false,
      message: planRequestErrors.plan_request_note_too_long!,
    };

  const client = await createClient();
  const { error } = await client.rpc("request_plan_change", {
    p_organization_id: context.activeMembership.organization_id,
    p_plan_id: planId,
    ...(note ? { p_note: note } : {}),
  });
  if (error)
    return {
      ok: false,
      message:
        planRequestErrors[error.message] ??
        "Talep gönderilemedi. Biraz sonra tekrar deneyin.",
    };
  revalidatePath("/app/plans");
  revalidatePath("/app/billing");
  return {
    ok: true,
    message:
      "Talebiniz Cael ekibine iletildi. Plan onaylanınca aboneliğiniz güncellenir.",
  };
}

/** Takes back the open plan request. */
export async function withdrawPlanRequestAction(): Promise<PlanRequestResult> {
  let context;
  try {
    context = await requireAuthorization("organization:update");
  } catch (error) {
    if (error instanceof AuthorizationError)
      return { ok: false, message: planRequestErrors.billing_access_denied! };
    throw error;
  }
  const client = await createClient();
  const { error } = await client.rpc("withdraw_plan_change_request", {
    p_organization_id: context.activeMembership.organization_id,
  });
  if (error)
    return {
      ok: false,
      message:
        planRequestErrors[error.message] ??
        "Talep geri alınamadı. Biraz sonra tekrar deneyin.",
    };
  revalidatePath("/app/plans");
  revalidatePath("/app/billing");
  return { ok: true, message: "Plan talebiniz geri alındı." };
}
