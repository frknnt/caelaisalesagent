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
