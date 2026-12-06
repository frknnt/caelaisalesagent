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
      label: "Full name",
      required: true,
      validations: { minLength: 2, maxLength: 120 },
    },
    {
      id: "work_email",
      type: "email",
      label: "Work email",
      required: true,
      validations: { maxLength: 254 },
    },
  ];
  if (has(/telefon|phone/))
    contact.push({
      id: "phone",
      type: "phone",
      label: "Phone",
      required: false,
    });

  const needs: ConversionField[] = [
    {
      id: "need",
      type: "textarea",
      label: "What do you need help with?",
      required: true,
      validations: { maxLength: 1000 },
    },
  ];
  if (has(/bütçe|butce|budget/))
    needs.push({
      id: "budget",
      type: "select",
      label: "Approximate budget",
      required: false,
      options: [
        { value: "under_10k", label: "Under 10k" },
        { value: "from_10k_to_50k", label: "10k to 50k" },
        { value: "over_50k", label: "Over 50k" },
      ],
    });
  if (has(/zaman|timeline|takvim|when/))
    needs.push({
      id: "timeline",
      type: "select",
      label: "When do you want to start?",
      required: false,
      options: [
        { value: "this_month", label: "This month" },
        { value: "this_quarter", label: "This quarter" },
        { value: "later", label: "Later" },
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
      label: "Brief (optional)",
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
      label: "Marketing permission",
      required: false,
      consent: {
        purpose: "marketing",
        text: "I agree to receive relevant product updates.",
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
    title: "Drafted lead form",
    steps: [
      {
        id: "contact_step",
        title: "Contact",
        fieldIds: contact.map((field) => field.id),
      },
      {
        id: "needs_step",
        title: "Your needs",
        fieldIds: needs.map((field) => field.id),
      },
    ],
    fields,
    successAction: {
      type: "message",
      message: "Thank you. A person from our team will review your request.",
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
    ? { key: "budget", label: "Approximate budget" }
    : ids.has("timeline")
      ? { key: "timeline", label: "Start time" }
      : { key: "full_name", label: "Name" };
  const resultTemplate: ResultTemplateDefinition = {
    contractVersion: 1,
    vertical,
    title: "Request summary",
    description: "A bounded summary of the request for the first conversation.",
    inputs: [
      { key: "need", label: "Need", required: true, maxLength: 200 },
      { ...second, required: false, maxLength: 80 },
    ],
    sections: [
      { id: "snapshot", title: "Your request" },
      { id: "next", title: "Safe next steps" },
    ],
    disclaimer:
      "This summary is informational and based only on the answers shown. It is not a quote or a promise.",
  };
  return { title: "Drafted lead form", schema, rubric, resultTemplate };
}
