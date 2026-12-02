import type { ResultTemplateDefinition } from "./types";

export const builtInResultTemplates = {
  "agency-readiness": {
    contractVersion: 1,
    vertical: "agency_consulting",
    title: "Growth readiness snapshot",
    description: "A bounded view of the next useful consulting conversation.",
    inputs: [
      {
        key: "primary_goal",
        label: "Primary goal",
        required: true,
        maxLength: 120,
      },
      { key: "team_size", label: "Team size", required: false, maxLength: 40 },
      {
        key: "current_process",
        label: "Current process",
        required: false,
        maxLength: 160,
      },
      {
        key: "biggest_constraint",
        label: "Biggest constraint",
        required: true,
        maxLength: 160,
      },
    ],
    sections: [
      { id: "snapshot", title: "Your snapshot" },
      { id: "gaps", title: "What to clarify" },
      { id: "next", title: "Safe next steps" },
    ],
    disclaimer:
      "This snapshot is informational and based only on the answers shown. It is not a promise of revenue, timing, or business outcome.",
  },
  "manufacturer-fit": {
    contractVersion: 1,
    vertical: "b2b_manufacturer",
    title: "Requirement-fit snapshot",
    description:
      "A source-aware checklist for a first manufacturing conversation.",
    inputs: [
      {
        key: "product_category",
        label: "Product category",
        required: true,
        maxLength: 120,
      },
      {
        key: "annual_volume",
        label: "Expected volume",
        required: false,
        maxLength: 60,
      },
      {
        key: "certification_need",
        label: "Certification need",
        required: false,
        maxLength: 120,
      },
      {
        key: "procurement_stage",
        label: "Procurement stage",
        required: true,
        maxLength: 80,
      },
    ],
    sections: [
      { id: "snapshot", title: "Requirement snapshot" },
      { id: "gaps", title: "Information still needed" },
      { id: "next", title: "Procurement checklist" },
    ],
    disclaimer:
      "This result does not confirm price, stock, production capacity, certification, or delivery time. A qualified representative must verify them.",
  },
  "education-path": {
    contractVersion: 1,
    vertical: "education",
    title: "Learning-path snapshot",
    description: "A bounded readiness checklist for a program conversation.",
    inputs: [
      {
        key: "learning_goal",
        label: "Learning goal",
        required: true,
        maxLength: 140,
      },
      {
        key: "experience_level",
        label: "Experience level",
        required: true,
        maxLength: 60,
      },
      {
        key: "weekly_hours",
        label: "Weekly study time",
        required: false,
        maxLength: 40,
      },
      {
        key: "preferred_format",
        label: "Preferred format",
        required: false,
        maxLength: 60,
      },
    ],
    sections: [
      { id: "snapshot", title: "Readiness snapshot" },
      { id: "gaps", title: "Questions to resolve" },
      { id: "next", title: "Suggested next steps" },
    ],
    disclaimer:
      "This snapshot is informational. It does not guarantee admission, scholarship, certification, employment, or a learning outcome.",
  },
} as const satisfies Record<string, ResultTemplateDefinition>;

export type BuiltInResultTemplateKey = keyof typeof builtInResultTemplates;

export function builtInTemplate(key: string): ResultTemplateDefinition | null {
  return key in builtInResultTemplates
    ? builtInResultTemplates[key as BuiltInResultTemplateKey]
    : null;
}
