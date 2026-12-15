import { pricingPlans, pricingRows } from "@/data/pricing";
import type { TemplatePackKey } from "@/lib/onboarding/template-packs";

/**
 * "Asistanınız ne için?" lines. A line shapes the panel only: suggested steps,
 * the integration catalog and template packs. It never changes a plan, price
 * or entitlement; those come from data/pricing.ts and billing.
 *
 * Every capability and integration is tagged honestly: "available" exists in
 * the product today, "planned" does not and is never shown as connected.
 */
export const assistantLines = [
  "universal",
  "ecommerce",
  "hospitality",
] as const;
export type AssistantLine = (typeof assistantLines)[number];

export const DEFAULT_LINE: AssistantLine = "universal";

export function isAssistantLine(value: unknown): value is AssistantLine {
  return (
    typeof value === "string" &&
    (assistantLines as readonly string[]).includes(value)
  );
}

export type Availability = "available" | "planned";

export type Capability = { label: string; status: Availability };

export type Integration = {
  name: string;
  group: string;
  status: Availability;
  /** Plan that includes it, read from data/pricing.ts. */
  plan?: string | undefined;
};

export type SuggestedStep = {
  title: string;
  detail: string;
  href: string;
  action: string;
};

export type LineDefinition = {
  key: AssistantLine;
  label: string;
  audience: string;
  capabilities: Capability[];
  integrations: Integration[];
  steps: SuggestedStep[];
  /** Ready template packs that fit; empty means a sector pack is planned. */
  templatePacks: TemplatePackKey[];
};

/**
 * Cael has no free plan: staff assign the plan (subscription "pending" until
 * then). Shown under the line chooser so nobody expects a free start.
 */
export const planStartNote =
  "Planınızı Cael ekibi atar. Plan atanana kadar kurulumu yapıp önizlemede deneyebilirsiniz; temsilci sitenizde canlı yanıt vermez.";

/** Name of the cheapest plan that includes a pricing row, if any. */
function planFor(rowLabel: string): string | undefined {
  const row = pricingRows.find((item) => item.label === rowLabel);
  if (!row) return undefined;
  const plan = pricingPlans.find(
    (item) => row.values[item.id] && row.values[item.id] !== "Dahil değil",
  );
  return plan?.name;
}

const crmPlan = planFor("CRM ve takvim bağlantıları");

const shared: Integration[] = [
  {
    name: "Genel CRM bağlantısı",
    group: "CRM",
    status: "available",
    plan: crmPlan,
  },
  {
    name: "Takvim ve randevu",
    group: "Takvim",
    status: "available",
    plan: crmPlan,
  },
  { name: "Webhook", group: "Otomasyon", status: "available", plan: crmPlan },
];

const planned = (group: string, names: string[]): Integration[] =>
  names.map((name) => ({ name, group, status: "planned" }));

const knowledgeStep: SuggestedStep = {
  title: "Bilgi kaynağı ekleyin",
  detail: "Web sitenizi, dosyalarınızı veya SSS metninizi onaya gönderin.",
  href: "/app/knowledge",
  action: "Kaynak ekle",
};
const setupStep: SuggestedStep = {
  title: "Kurulumu tamamlayın",
  detail: "Adım adım ilerleyip temsilcinizi önizleme kanıtıyla yayınlayın.",
  href: "/app/onboarding",
  action: "Kuruluma git",
};

export const lineDefinitions: Record<AssistantLine, LineDefinition> = {
  universal: {
    key: "universal",
    label: "Genel",
    audience: "Her işletme için: hizmet, ajans, okul, klinik, yazılım",
    capabilities: [
      {
        label: "Web sitenizden, dosyalardan ve SSS'den yanıt verir",
        status: "available",
      },
      {
        label: "Müşteri adayı toplar, konuşmayı ekibinize devreder",
        status: "available",
      },
      { label: "Sohbet ve formlar için tek gelen kutusu", status: "available" },
    ],
    integrations: [
      ...shared,
      ...planned("CRM", ["HubSpot", "Pipedrive", "Salesforce"]),
    ],
    steps: [
      knowledgeStep,
      {
        title: "Formunuzu yayınlayın",
        detail: "Nitelendirme sorularını sohbet içinde sorun.",
        href: "/app/conversions",
        action: "Formlara git",
      },
      setupStep,
    ],
    templatePacks: [
      "agency_consulting",
      "b2b_manufacturer",
      "education",
      "b2b_saas",
    ],
  },
  ecommerce: {
    key: "ecommerce",
    label: "E-ticaret",
    audience: "Online mağazalar için",
    capabilities: [
      {
        label: "Kargo, iade ve ürün sorularını onaylı bilgilerinizle yanıtlar",
        status: "available",
      },
      {
        label: "Düz bir sorudan ürün bulur, ürün kartı gösterir",
        status: "planned",
      },
      { label: "Sohbette sipariş durumu ve sepete ekleme", status: "planned" },
    ],
    integrations: [
      ...planned("Mağaza", [
        "Shopify",
        "WooCommerce",
        "ikas",
        "IdeaSoft",
        "T-Soft",
        "PrestaShop",
      ]),
      ...planned("Katalog", ["Ürün akışı (XML/CSV feed)"]),
      ...shared,
    ],
    steps: [
      {
        ...knowledgeStep,
        title: "Mağaza politikalarınızı ekleyin",
        detail:
          "Kargo, iade, ödeme ve beden tablosu sayfalarınızı kaynak yapın.",
      },
      {
        title: "Ekibe devir kuralını ayarlayın",
        detail: "Sipariş ve iade sorunlarında konuşma ekibinize geçsin.",
        href: "/app/agent",
        action: "Temsilci ayarları",
      },
      setupStep,
    ],
    templatePacks: [],
  },
  hospitality: {
    key: "hospitality",
    label: "Konaklama",
    audience: "Otel, pansiyon ve kiralık konaklama için",
    capabilities: [
      {
        label: "Oda, olanak ve politika sorularını gece gündüz yanıtlar",
        status: "available",
      },
      {
        label: "Rezervasyon talebini toplar, ekibinize devreder",
        status: "available",
      },
      {
        label: "Rezervasyon sisteminizden müsaitlik ve fiyat",
        status: "planned",
      },
    ],
    integrations: [
      ...planned("Rezervasyon", [
        "HotelRunner",
        "Elektraweb",
        "Mews",
        "Beds24",
        "Cloudbeds",
      ]),
      ...shared,
    ],
    steps: [
      {
        ...knowledgeStep,
        title: "Tesis bilgilerinizi ekleyin",
        detail: "Odalar, olanaklar, giriş-çıkış saatleri ve iptal politikası.",
      },
      {
        title: "Rezervasyon talep formu kurun",
        detail: "Tarih, kişi sayısı ve iletişim bilgisini sohbette alın.",
        href: "/app/conversions",
        action: "Formlara git",
      },
      setupStep,
    ],
    templatePacks: [],
  },
};

export function lineOrDefault(value: unknown): AssistantLine {
  return isAssistantLine(value) ? value : DEFAULT_LINE;
}
