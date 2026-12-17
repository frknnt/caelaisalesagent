/**
 * Plan catalog as the database publishes it (`public_plan_catalog`). Amounts
 * are integer kuruş in TRY, VAT excluded. Nothing here invents a price: a
 * missing catalog leaves only the offer request.
 */

import { INTERNAL_PLAN_IDS } from "./pending";

export function isTestPlanId(id: string): boolean {
  return /^(e2e_|race_)/i.test(id);
}

export const ADDON_METRICS = [
  "credits",
  "agent",
  "site",
  "message",
  "ingestion",
  "storage",
  "seat",
  "connector",
] as const;
export type AddonMetric = (typeof ADDON_METRICS)[number];

export type CatalogLimit = {
  soft_limit: number | null;
  hard_limit: number | null;
  grace_amount: number;
};

export type CatalogPlan = {
  id: string;
  name: string;
  audience: string;
  description: string;
  features: string[];
  recommended: boolean;
  monthlyKurus: number;
  annualKurus: number | null;
  limits: Partial<Record<string, CatalogLimit>>;
};

export type CatalogAddon = {
  key: string;
  title: string;
  detail: string;
  metric: AddonMetric;
  quantity: number;
  priceKurus: number;
};

export type PlanCatalogData = { plans: CatalogPlan[]; addons: CatalogAddon[] };

const BYTES_PER_GB = 1024 ** 3;

/** Storage is metered in bytes; people think in GB. */
export function toDisplayQuantity(metric: string, quantity: number) {
  return metric === "storage" ? quantity / BYTES_PER_GB : quantity;
}
export function fromDisplayQuantity(metric: string, quantity: number) {
  return metric === "storage" ? Math.round(quantity * BYTES_PER_GB) : quantity;
}

const metricUnits: Record<string, string> = {
  credits: "yanıt kredisi",
  agent: "asistan",
  site: "site",
  message: "mesaj",
  ingestion: "bilgi işleme",
  storage: "GB depolama",
  seat: "kullanıcı",
  connector: "bağlantı",
};

const integer = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });

export function quantityLabel(metric: string, quantity: number) {
  return `${integer.format(toDisplayQuantity(metric, quantity))} ${metricUnits[metric] ?? metric}`;
}

const lira = new Intl.NumberFormat("tr-TR", {
  style: "currency",
  currency: "TRY",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** "1.500 ₺"; kuruş are shown only when the amount has them. */
export function formatKurus(kurus: number) {
  return lira.format(kurus / 100);
}

/** Price as a visitor reads it: VAT excluded; 0 means the price is quoted. */
export function formatPlanPrice(kurus: number) {
  return kurus === 0 ? "Özel teklif" : `${formatKurus(kurus)} + KDV`;
}

/**
 * Turkish amount input to kuruş: "1500", "1.500", "1.500,50", "1500,5".
 * A dot followed by exactly three digits is a thousands separator; a comma
 * (or a dot with one or two digits) is the decimal mark. `null` when invalid.
 */
export function parseLira(input: string): number | null {
  const value = input.replace(/[\s₺]/g, "").replace(/TL$/i, "");
  if (!value) return null;
  let normalized: string;
  if (value.includes(",")) {
    if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(value))
      return null;
    normalized = value.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(value)) {
    normalized = value.replace(/\./g, "");
  } else if (/^\d+(\.\d{1,2})?$/.test(value)) {
    normalized = value;
  } else {
    return null;
  }
  const kurus = Math.round(Number(normalized) * 100);
  return Number.isSafeInteger(kurus) && kurus >= 0 && kurus <= 100_000_000_000
    ? kurus
    : null;
}

/** Kuruş back to the panel's input format ("1500,50" or "1500"). */
export function kurusToInput(kurus: number | null | undefined) {
  if (kurus === null || kurus === undefined) return "";
  const lira = Math.trunc(kurus / 100);
  const rest = kurus % 100;
  return rest ? `${lira},${String(rest).padStart(2, "0")}` : String(lira);
}

const asText = (value: unknown) => (typeof value === "string" ? value : "");

/** Validates the RPC's JSON; malformed entries are dropped, never guessed. */
export function normalizeCatalog(raw: unknown): PlanCatalogData {
  const data = (raw ?? {}) as { plans?: unknown; addons?: unknown };
  const plans = Array.isArray(data.plans) ? data.plans : [];
  const addons = Array.isArray(data.addons) ? data.addons : [];
  return {
    plans: plans.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const plan = item as Record<string, unknown>;
      const monthly = plan.monthly_kurus;
      const annual = plan.annual_kurus;
      if (
        typeof plan.id !== "string" ||
        INTERNAL_PLAN_IDS.has(plan.id) ||
        isTestPlanId(plan.id) ||
        typeof monthly !== "number" ||
        !Number.isSafeInteger(monthly) ||
        monthly < 0 ||
        (annual != null &&
          (typeof annual !== "number" ||
            !Number.isSafeInteger(annual) ||
            annual < 0))
      )
        return [];
      return [
        {
          id: plan.id,
          name: asText(plan.name) || plan.id,
          audience: asText(plan.audience),
          description: asText(plan.description),
          features: Array.isArray(plan.features)
            ? plan.features.filter(
                (feature): feature is string => typeof feature === "string",
              )
            : [],
          recommended: plan.recommended === true,
          monthlyKurus: monthly,
          annualKurus: annual ?? null,
          limits: (plan.limits ?? {}) as Record<string, CatalogLimit>,
        },
      ];
    }),
    addons: addons.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const addon = item as Record<string, unknown>;
      const price = addon.price_kurus;
      if (
        typeof addon.key !== "string" ||
        typeof price !== "number" ||
        !Number.isSafeInteger(price) ||
        price < 0 ||
        typeof addon.quantity !== "number" ||
        !Number.isSafeInteger(addon.quantity) ||
        addon.quantity <= 0 ||
        !(ADDON_METRICS as readonly unknown[]).includes(addon.metric)
      )
        return [];
      return [
        {
          key: addon.key,
          title: asText(addon.title) || addon.key,
          detail: asText(addon.detail),
          metric: addon.metric as AddonMetric,
          quantity: addon.quantity,
          priceKurus: price,
        },
      ];
    }),
  };
}

/** Limit rows shown on a plan card, in this order. */
export const cardLimitMetrics = [
  ["credits", "Yanıt kredisi / ay"],
  ["agent", "Asistan"],
  ["site", "Site"],
  ["message", "Mesaj / ay"],
  ["seat", "Kullanıcı"],
  ["connector", "Bağlantı"],
] as const;

const count = new Intl.NumberFormat("tr-TR");
export function limitValue(limit: CatalogLimit | undefined) {
  if (!limit || limit.hard_limit === undefined) return "—";
  if (limit.hard_limit === null) return "Sınırsız";
  return count.format(limit.hard_limit);
}

/** The catalog for plan cards: only when at least one plan is published. */
export function publishedPlans(catalog: PlanCatalogData | null) {
  return catalog && catalog.plans.length ? catalog : null;
}
