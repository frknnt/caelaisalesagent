import type {
  Integration,
  IntegrationCategory,
  IntegrationStatus,
} from "@/types/content";

/**
 * Status reflects the product roadmap. Change a status here only when the
 * connection actually ships.
 */
export const integrations: Integration[] = [
  {
    name: "HubSpot",
    category: "CRM",
    status: "Planned",
    description: "Kişiler, fırsatlar ve konuşma özetleri.",
  },
  {
    name: "Salesforce",
    category: "CRM",
    status: "Planned",
    description: "Lead’ler, fırsatlar ve sahip ataması.",
  },
  {
    name: "Pipedrive",
    category: "CRM",
    status: "Planned",
    description: "Kişiler, fırsatlar ve pipeline aşaması güncellemeleri.",
  },
  {
    name: "Slack",
    category: "Messaging",
    status: "Considering",
    description: "Temsilcilerinizin takip ettiği kanalda devretme uyarıları.",
  },
  {
    name: "Gmail",
    category: "Email",
    status: "Considering",
    description: "Ortak bir adresten takipler ve yanıtlar.",
  },
  {
    name: "Outlook",
    category: "Email",
    status: "Considering",
    description: "İş posta kutusundan takipler ve yanıtlar.",
  },
  {
    name: "WhatsApp",
    category: "Messaging",
    status: "Planned",
    description: "Aynı lead bağlamıyla iki yönlü konuşmalar.",
  },
  {
    name: "Instagram",
    category: "Messaging",
    status: "Planned",
    description: "Tek gelen kutusuna yönlendirilen doğrudan mesajlar.",
  },
  {
    name: "LinkedIn",
    category: "Messaging",
    status: "Considering",
    description: "Lead formu yanıtları yeni konuşmalar olarak.",
  },
  {
    name: "Shopify",
    category: "Commerce",
    status: "Considering",
    description: "Mağaza verisinden katalog ve sipariş yanıtları.",
  },
  {
    name: "Stripe",
    category: "Commerce",
    status: "Considering",
    description: "Kaynaktan okunan plan ve ödeme durumu.",
  },
  {
    name: "Calendly",
    category: "Calendar",
    status: "Planned",
    description: "Randevu bağlantıları ve onaylı toplantı etkinlikleri.",
  },
  {
    name: "Google Calendar",
    category: "Calendar",
    status: "Planned",
    description: "Canlı uygunluk ve toplantı oluşturma.",
  },
  {
    name: "Microsoft Teams",
    category: "Messaging",
    status: "Considering",
    description:
      "Temsilciler için toplantı bağlantıları ve devretme uyarıları.",
  },
  {
    name: "Intercom",
    category: "Support",
    status: "Considering",
    description: "Destek taleplerini doğru ekibe iletin.",
  },
  {
    name: "Zendesk",
    category: "Support",
    status: "Considering",
    description: "Konuşma satışla ilgili değilse destek kaydı açın.",
  },
];

export const integrationCategories: IntegrationCategory[] = [
  "CRM",
  "Messaging",
  "Email",
  "Calendar",
  "Commerce",
  "Support",
];

export const integrationStatusNotes: Record<IntegrationStatus, string> = {
  "In development": "Şu an geliştiriliyor.",
  Planned: "Ürün yol haritasında.",
  Considering: "Değerlendiriliyor. Sırayı talepler belirler.",
};

export function integrationsByName(names: string[]) {
  return names.flatMap((name) =>
    integrations.filter((integration) => integration.name === name),
  );
}

export const marqueeRows = [
  [
    "HubSpot",
    "WhatsApp",
    "Google Calendar",
    "Salesforce",
    "Gmail",
    "Shopify",
    "Slack",
    "Zendesk",
  ],
  [
    "Instagram",
    "Pipedrive",
    "Outlook",
    "Calendly",
    "Stripe",
    "LinkedIn",
    "Intercom",
    "Microsoft Teams",
  ],
];

export const stackNames = [
  "HubSpot",
  "Salesforce",
  "Pipedrive",
  "Slack",
  "Shopify",
  "Stripe",
  "Calendly",
  "Intercom",
  "Zendesk",
];
