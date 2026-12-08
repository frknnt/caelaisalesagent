import { pricingPlans, pricingRows } from "@/data/pricing";
import type { BillingMetric } from "@/lib/billing/types";
import type { PricingPlan } from "@/types/content";

import type { AssistantLine } from "./assistant-line";

/**
 * Plan page skeleton per assistant line. Every amount is null until the
 * pricing owner sets it here: the page then shows the plan's own wording from
 * data/pricing.ts ("Ücretsiz", "Özel teklif") and never a made-up number.
 * Filling monthly/annual turns the monthly/annual switch on by itself.
 * Amounts are display only; billing and entitlements stay authoritative.
 */
export type Money = { amount: number; currency: "TRY" | "USD" | "EUR" };

export type PlanOffer = {
  planId: PricingPlan["id"];
  monthly: Money | null;
  annual: Money | null;
  trialDays: number | null;
  recommended?: boolean;
};

export type AddOn = {
  key: string;
  title: string;
  detail: string;
  /** The billing metric it would raise; add-ons map to metered limits only. */
  metric: BillingMetric;
  monthly: Money | null;
};

export type AddOnGroup = { title: string; detail: string; items: AddOn[] };

const unpriced = (planId: string, recommended = false): PlanOffer => ({
  planId,
  monthly: null,
  annual: null,
  trialDays: null,
  ...(recommended ? { recommended } : {}),
});

const offers = (): PlanOffer[] => [
  unpriced("build"),
  unpriced("team", true),
  unpriced("scale"),
];

export const planOffers: Record<AssistantLine, PlanOffer[]> = {
  universal: offers(),
  ecommerce: offers(),
  hospitality: offers(),
};

export const addOnGroups: AddOnGroup[] = [
  {
    title: "Daha fazla hacim",
    detail: "Plan limitini aşınca, planı değiştirmeden.",
    items: [
      {
        key: "messages",
        title: "Ek konuşma paketi",
        detail: "Dönem başına ek temsilci yanıtı.",
        metric: "message",
        monthly: null,
      },
      {
        key: "storage",
        title: "Ek bilgi kaynağı alanı",
        detail: "Daha fazla belge ve sayfa için depolama.",
        metric: "storage",
        monthly: null,
      },
    ],
  },
  {
    title: "Daha fazla ekip ve site",
    detail: "Büyüyen ekipler ve çok siteli işletmeler için.",
    items: [
      {
        key: "seat",
        title: "Ek kullanıcı",
        detail: "Gelen kutusunda bir kişi daha.",
        metric: "seat",
        monthly: null,
      },
      {
        key: "site",
        title: "Ek site",
        detail: "Ayrı bir web sitesi için ayrı temsilci.",
        metric: "site",
        monthly: null,
      },
      {
        key: "connector",
        title: "Ek bağlantı",
        detail: "Bir CRM, takvim veya webhook bağlantısı daha.",
        metric: "connector",
        monthly: null,
      },
    ],
  },
];

export type Billing = "monthly" | "annual";

/** The switch is shown only when at least one plan has both amounts. */
export function hasPeriodChoice(list: PlanOffer[]) {
  return list.some((offer) => offer.monthly && offer.annual);
}

const formatters = new Map<string, Intl.NumberFormat>();
export function formatMoney(money: Money) {
  let format = formatters.get(money.currency);
  if (!format) {
    format = new Intl.NumberFormat("tr-TR", {
      style: "currency",
      currency: money.currency,
      maximumFractionDigits: 0,
    });
    formatters.set(money.currency, format);
  }
  return format.format(money.amount);
}

export type PlanCard = {
  plan: PricingPlan;
  offer: PlanOffer;
  /** A formatted amount, or the plan's own wording when there is none. */
  price: string;
  priced: boolean;
  limits: { label: string; value: string }[];
};

export function planCards(line: AssistantLine, billing: Billing): PlanCard[] {
  return planOffers[line].flatMap((offer) => {
    const plan = pricingPlans.find((item) => item.id === offer.planId);
    if (!plan) return [];
    const money = billing === "annual" ? offer.annual : offer.monthly;
    return [
      {
        plan,
        offer,
        price: money ? formatMoney(money) : plan.price,
        priced: Boolean(money),
        limits: pricingRows.map((row) => ({
          label: row.label,
          value: row.values[plan.id] ?? "—",
        })),
      },
    ];
  });
}
