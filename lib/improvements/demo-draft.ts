import type {
  ConversionField,
  ConversionSchemaDefinition,
} from "@/lib/conversion-schema/types";
import type {
  ResultTemplateDefinition,
  ResultVertical,
} from "@/lib/instant-results/types";

import type { DraftRubric, GeneratedDraft } from "./types";

/**
 * Deterministic stand-in for a model, used by the free `demo` adapter. It maps
 * keywords of the operator request to known-good building blocks, so the
 * whole review flow can be tested without a network or a paid API. It does
 * not filter risky requests: the risk and quality checks must catch them.
 */
export function buildDemoDraft(request: string): GeneratedDraft {
  const text = request.toLocaleLowerCase("tr");
  const has = (pattern: RegExp) => pattern.test(text);

  const contact: ConversionField[] = [
    {
      id: "full_name",
      type: "text",
      label: "Ad soyad",
      required: true,
      validations: { minLength: 2, maxLength: 120 },
    },
    {
      id: "work_email",
      type: "email",
      label: "İş e-postası",
      required: true,
      validations: { maxLength: 254 },
    },
  ];
  if (has(/telefon|phone/))
    contact.push({
      id: "phone",
      type: "phone",
      label: "Telefon",
      required: false,
    });

  const needs: ConversionField[] = [
    {
      id: "need",
      type: "textarea",
      label: "Hangi konuda yardıma ihtiyacınız var?",
      required: true,
      validations: { maxLength: 1000 },
    },
  ];
  if (has(/bütçe|butce|budget/))
    needs.push({
      id: "budget",
      type: "select",
      label: "Yaklaşık bütçe",
      required: false,
      options: [
        { value: "under_10k", label: "10 bin altı" },
        { value: "from_10k_to_50k", label: "10–50 bin" },
        { value: "over_50k", label: "50 bin üzeri" },
      ],
    });
  if (has(/zaman|timeline|takvim|when/))
    needs.push({
      id: "timeline",
      type: "select",
      label: "Ne zaman başlamak istiyorsunuz?",
      required: false,
      options: [
        { value: "this_month", label: "Bu ay" },
        { value: "this_quarter", label: "Bu çeyrek" },
        { value: "later", label: "Daha sonra" },
      ],
    });
  if (has(/kimlik|national id|identity/))
    needs.push({
      id: "national_id",
      type: "text",
      label: "TC kimlik no",
      required: false,
    });
  if (has(/dosya|file|brief/))
    needs.push({
      id: "attachment",
      type: "file",
      label: "Özet dosya (isteğe bağlı)",
      required: false,
      validations: {
        maxFileBytes: 5_000_000,
        allowedMimeTypes: ["application/pdf", "text/plain"],
      },
    });
  if (has(/izin|kvkk|consent|pazarlama|marketing/))
    needs.push({
      id: "marketing_consent",
      type: "consent",
      label: "Pazarlama izni",
      required: false,
      consent: {
        purpose: "marketing",
        text: "İlgili ürün güncellemelerini almayı kabul ediyorum.",
        textVersion: "marketing-v1",
      },
    });

  const vertical: ResultVertical = has(/eğitim|egitim|education|kurs|course/)
    ? "education"
    : has(/üretim|uretim|manufactur|fabrika|factory/)
      ? "b2b_manufacturer"
      : "agency_consulting";
  const fields = [...contact, ...needs];
  const schema: ConversionSchemaDefinition = {
    contractVersion: 1,
    title: "Taslak müşteri formu",
    steps: [
      {
        id: "contact_step",
        title: "İletişim",
        fieldIds: contact.map((field) => field.id),
      },
      {
        id: "needs_step",
        title: "İhtiyaçlarınız",
        fieldIds: needs.map((field) => field.id),
      },
    ],
    fields,
    successAction: {
      type: "message",
      message: "Teşekkürler. Ekibimizden bir kişi talebinizi inceleyecek.",
    },
  };
  const ids = new Set(fields.map((field) => field.id));
  const rubric: DraftRubric = {
    key: "drafted-rubric",
    criteria: [
      { key: "need", weight: 40, fields: ["need"], required: true },
      ...(ids.has("budget")
        ? [
            {
              key: "budget" as const,
              weight: 30,
              fields: ["budget"],
              required: false,
            },
          ]
        : []),
      ...(ids.has("timeline")
        ? [
            {
              key: "timeline" as const,
              weight: 20,
              fields: ["timeline"],
              required: false,
            },
          ]
        : []),
      {
        key: "engagement",
        weight: 10,
        fields: ["work_email"],
        required: false,
      },
    ],
    thresholds: { qualified: 70, promising: 40 },
  };
  const second = ids.has("budget")
    ? { key: "budget", label: "Yaklaşık bütçe" }
    : ids.has("timeline")
      ? { key: "timeline", label: "Başlangıç zamanı" }
      : { key: "full_name", label: "Ad" };
  const resultTemplate: ResultTemplateDefinition = {
    contractVersion: 1,
    vertical,
    title: "Talep özeti",
    description: "İlk görüşme için talebin sınırlı özeti.",
    inputs: [
      { key: "need", label: "İhtiyaç", required: true, maxLength: 200 },
      { ...second, required: false, maxLength: 80 },
    ],
    sections: [
      { id: "snapshot", title: "Talebiniz" },
      { id: "next", title: "Güvenli sonraki adımlar" },
    ],
    disclaimer:
      "Bu özet yalnızca gösterilen yanıtlara dayanır ve bilgilendirme amaçlıdır. Teklif veya taahhüt değildir.",
  };
  return { title: "Taslak müşteri formu", schema, rubric, resultTemplate };
}
