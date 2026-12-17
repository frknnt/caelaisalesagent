import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import { normalizeCatalog, type PlanCatalogData } from "./catalog";
import { customerPlanName } from "./pending";

/**
 * The published catalog, read on the server without a session so the
 * pricing page stays cacheable. `null` when it cannot be read. With no
 * published plan the pages ask for an offer (see `publishedPlans`), never a
 * guessed price.
 */
export async function loadPublicCatalog(): Promise<PlanCatalogData | null> {
  try {
    // Server only: the catalog RPC returns published data alone, and reading
    // it without cookies keeps the pricing page cacheable.
    const { data, error } = await createAdminClient().rpc(
      "public_plan_catalog",
    );
    if (error) return null;
    return normalizeCatalog(data);
  } catch {
    return null;
  }
}

export type AddonPurchase = {
  id: string;
  addonKey: string;
  title: string;
  metric: string;
  quantity: number;
  priceKurus: number;
  status: "active" | "pending" | "rejected";
  periodEnd: string;
  createdAt: string;
};

export type PlanSummary = {
  planId: string;
  planName: string | null;
  periodStart: string;
  periodEnd: string;
  monthlyKurus: number | null;
  annualKurus: number | null;
  canBuyAddons: boolean;
  addons: AddonPurchase[];
};

/** The member's own plan, its locked price and this period's add-ons. */
export async function loadPlanSummary(
  organizationId: string,
): Promise<PlanSummary | null> {
  const client = await createClient();
  const { data, error } = await client.rpc("billing_plan_summary", {
    p_organization_id: organizationId,
  });
  if (error || !data) return null;
  const raw = data as Record<string, unknown>;
  const num = (value: unknown) =>
    value === null || value === undefined ? null : Number(value);
  return {
    planId: String(raw.plan_id),
    planName: customerPlanName(
      String(raw.plan_id),
      typeof raw.plan_name === "string" ? raw.plan_name : null,
    ),
    periodStart: String(raw.period_start),
    periodEnd: String(raw.period_end),
    monthlyKurus: num(raw.monthly_kurus),
    annualKurus: num(raw.annual_kurus),
    canBuyAddons: raw.can_buy_addons === true,
    addons: (Array.isArray(raw.addons) ? raw.addons : []).map((item) => {
      const addon = item as Record<string, unknown>;
      return {
        id: String(addon.id),
        addonKey: String(addon.addon_key),
        title: String(addon.title),
        metric: String(addon.metric),
        quantity: Number(addon.quantity),
        priceKurus: Number(addon.price_kurus),
        status: addon.status as AddonPurchase["status"],
        periodEnd: String(addon.period_end),
        createdAt: String(addon.created_at),
      };
    }),
  };
}
