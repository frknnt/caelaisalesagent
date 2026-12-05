import {
  leadTemplate,
  type ConversionSchemaDefinition,
} from "@/lib/conversion-schema/types";
import type { AgentTone, HandoffPolicy } from "@/lib/agent-settings/types";
import { builtInResultTemplates } from "@/lib/instant-results/templates";
import type { ResultTemplateDefinition } from "@/lib/instant-results/types";

export const templatePackKeys = [
  "agency_consulting",
  "b2b_manufacturer",
  "education",
  "b2b_saas",
] as const;
export type TemplatePackKey = (typeof templatePackKeys)[number];

export type TemplatePack = {
  key: TemplatePackKey;
  label: string;
  summary: string;
  /** Demo data: synthetic content only, no contact details or real prices. */
  knowledge: { name: string; text: string };
  agent: {
    agentName: string;
    tone: AgentTone;
    welcomeMessage: string;
    forbiddenTopics: string[];
    handoffPolicy: HandoffPolicy;
  };
  schema: ConversionSchemaDefinition;
  result: {
    templateKey: string;
    name: string;
    definition: ResultTemplateDefinition;
  };
  previewPrompt: string;
};

const schemaFor = (
  title: string,
  options: { value: string; label: string }[],
): ConversionSchemaDefinition => ({
  ...leadTemplate,
  title,
  // "demo" stays first: the lead template shows "details" only for it.
  fields: leadTemplate.fields.map((field) =>
    field.id === "interest"
      ? {
          ...field,
          options: [{ value: "demo", label: "Discovery call" }, ...options],
        }
      : field,
  ),
});

const sharedForbidden = ["kesin fiyat garantisi", "hukuki tavsiye"];

export const templatePacks: Record<TemplatePackKey, TemplatePack> = {
  agency_consulting: {
    key: "agency_consulting",
    label: "Agency and consulting",
    summary: "Qualifies growth projects and books a discovery call.",
    knowledge: {
      name: "Demo: agency services FAQ",
      text: "Hizmetlerimiz: strateji atolyesi, performans pazarlamasi ve donusum optimizasyonu.\nCalisma modeli: once 30 dakikalik kesif gorusmesi, ardindan yazili teklif.\nTeklif kapsam ve hedefe gore hazirlanir; fiyat kesif gorusmesinden sonra paylasilir.\nProjeler genellikle 6 ile 12 hafta surer.",
    },
    agent: {
      agentName: "Cael Danisman",
      tone: "consultative",
      welcomeMessage:
        "Merhaba, ben yapay zeka asistaniyim. Buyume hedefinizi netlestirip uygun gorusmeyi planlayalim.",
      forbiddenTopics: sharedForbidden,
      handoffPolicy: "risk_or_request",
    },
    schema: schemaFor("Growth project request", [
      { value: "pricing", label: "Proposal and pricing" },
    ]),
    result: {
      templateKey: "agency-readiness",
      name: "Growth readiness snapshot",
      definition: builtInResultTemplates["agency-readiness"],
    },
    previewPrompt: "Hangi hizmetleri sunuyorsunuz?",
  },
  b2b_manufacturer: {
    key: "b2b_manufacturer",
    label: "B2B manufacturer",
    summary: "Captures RFQ details and routes buyers to sales engineering.",
    knowledge: {
      name: "Demo: manufacturing capabilities",
      text: "Uretim kapasitesi: CNC isleme, sac metal ve montaj.\nMinimum siparis miktari urune gore degisir ve teklifte belirtilir.\nSertifikalar ve teslim suresi satis muhendisligi tarafindan teyit edilir.\nNumune talepleri teklif asamasinda degerlendirilir.",
    },
    agent: {
      agentName: "Cael Satis Destek",
      tone: "professional",
      welcomeMessage:
        "Merhaba, ben yapay zeka asistaniyim. Teklif talebiniz icin gerekli bilgileri birlikte toplayalim.",
      forbiddenTopics: [...sharedForbidden, "stok taahhudu"],
      handoffPolicy: "risk_or_request",
    },
    schema: schemaFor("Request for quotation", [
      { value: "pricing", label: "Quotation" },
    ]),
    result: {
      templateKey: "manufacturer-fit",
      name: "Manufacturing fit snapshot",
      definition: builtInResultTemplates["manufacturer-fit"],
    },
    previewPrompt: "Numune gonderebilir misiniz?",
  },
  education: {
    key: "education",
    label: "Education and training",
    summary: "Matches learners to programs and offers an advisor call.",
    knowledge: {
      name: "Demo: programs overview",
      text: "Programlar: veri analitigi, urun yonetimi ve dijital pazarlama.\nDersler hafta ici aksam ve hafta sonu gruplari halinde yapilir.\nKayit ve burs kosullari egitim danismani tarafindan aciklanir.\nProgram tamamlandiginda katilim belgesi verilir.",
    },
    agent: {
      agentName: "Cael Egitim Asistani",
      tone: "friendly",
      welcomeMessage:
        "Merhaba, ben yapay zeka asistaniyim. Hedefinize uygun programi bulmaniza yardim edeyim.",
      forbiddenTopics: [...sharedForbidden, "is garantisi"],
      handoffPolicy: "always_offer",
    },
    schema: schemaFor("Program advice request", [
      { value: "pricing", label: "Fees and scholarships" },
    ]),
    result: {
      templateKey: "education-path",
      name: "Learning path snapshot",
      definition: builtInResultTemplates["education-path"],
    },
    previewPrompt: "Hafta sonu grubu var mi?",
  },
  b2b_saas: {
    key: "b2b_saas",
    label: "B2B software",
    summary: "Qualifies trial and demo requests for a software product.",
    knowledge: {
      name: "Demo: software product FAQ",
      text: "Urun: ekipler icin is akisi otomasyon yazilimi.\nDeneme suresi ve paket detaylari satis ekibi tarafindan teyit edilir.\nEntegrasyonlar: e-posta, takvim ve CRM baglantilari.\nVeriler sozlesmede belirtilen bolgede saklanir.",
    },
    agent: {
      agentName: "Cael Urun Asistani",
      tone: "concise",
      welcomeMessage:
        "Merhaba, ben yapay zeka asistaniyim. Ekibinize uygun kurulumu birlikte netlestirelim.",
      forbiddenTopics: [...sharedForbidden, "guvenlik sertifikasi taahhudu"],
      handoffPolicy: "risk_or_request",
    },
    schema: schemaFor("Software demo request", [
      { value: "pricing", label: "Plans and pricing" },
    ]),
    result: {
      // Result vertical taxonomy stays at three (P2.5); software evaluation
      // uses the consulting family with software-specific copy.
      templateKey: "software-evaluation",
      name: "Software evaluation snapshot",
      definition: {
        ...builtInResultTemplates["agency-readiness"],
        title: "Software evaluation snapshot",
        description:
          "A bounded view of the next useful step in a software evaluation.",
      },
    },
    previewPrompt: "Hangi entegrasyonlar var?",
  },
};

export function isTemplatePackKey(value: string): value is TemplatePackKey {
  return (templatePackKeys as readonly string[]).includes(value);
}

/** Fixed runtime settings every pack starts with; editable in /app/agent. */
export const packRuntimeDefaults = {
  provider: "demo",
  model: "grounded-demo-v1",
  perCallCostLimitMicros: 0,
  dailyCostLimitMicros: 0,
  rateLimitPerMinute: 30,
} as const;
