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
          options: [{ value: "demo", label: "Keşif görüşmesi" }, ...options],
        }
      : field,
  ),
});

const sharedForbidden = ["kesin fiyat garantisi", "hukuki tavsiye"];

export const templatePacks: Record<TemplatePackKey, TemplatePack> = {
  agency_consulting: {
    key: "agency_consulting",
    label: "Ajans ve danışmanlık",
    summary: "Büyüme projelerini nitelendirir ve keşif görüşmesi planlar.",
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
    schema: schemaFor("Büyüme projesi talebi", [
      { value: "pricing", label: "Teklif ve fiyatlandırma" },
    ]),
    result: {
      templateKey: "agency-readiness",
      name: "Büyüme hazırlığı özeti",
      definition: builtInResultTemplates["agency-readiness"],
    },
    previewPrompt: "Hangi hizmetleri sunuyorsunuz?",
  },
  b2b_manufacturer: {
    key: "b2b_manufacturer",
    label: "B2B üretici",
    summary:
      "Teklif talebi ayrıntılarını toplar ve alıcıları satış mühendisliğine yönlendirir.",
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
    schema: schemaFor("Fiyat teklifi talebi", [
      { value: "pricing", label: "Fiyat teklifi" },
    ]),
    result: {
      templateKey: "manufacturer-fit",
      name: "Üretim uygunluğu özeti",
      definition: builtInResultTemplates["manufacturer-fit"],
    },
    previewPrompt: "Numune gonderebilir misiniz?",
  },
  education: {
    key: "education",
    label: "Eğitim ve öğretim",
    summary:
      "Katılımcıları programlarla eşleştirir ve danışman görüşmesi sunar.",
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
    schema: schemaFor("Program danışmanlığı talebi", [
      { value: "pricing", label: "Ücretler ve burslar" },
    ]),
    result: {
      templateKey: "education-path",
      name: "Öğrenme yolu özeti",
      definition: builtInResultTemplates["education-path"],
    },
    previewPrompt: "Hafta sonu grubu var mi?",
  },
  b2b_saas: {
    key: "b2b_saas",
    label: "B2B yazılım",
    summary: "Yazılım ürünü için deneme ve demo taleplerini nitelendirir.",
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
    schema: schemaFor("Yazılım demosu talebi", [
      { value: "pricing", label: "Planlar ve fiyatlandırma" },
    ]),
    result: {
      // Result vertical taxonomy stays at three (P2.5); software evaluation
      // uses the consulting family with software-specific copy.
      templateKey: "software-evaluation",
      name: "Yazılım değerlendirme özeti",
      definition: {
        ...builtInResultTemplates["agency-readiness"],
        title: "Yazılım değerlendirme özeti",
        description:
          "Yazılım değerlendirmesindeki bir sonraki yararlı adıma ilişkin sınırlı bir görünüm.",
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
