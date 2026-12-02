import { createHash } from "node:crypto";

import type {
  GeneratedInstantResult,
  ResultSection,
  ResultTemplateDefinition,
} from "./types";

const piiKey =
  /(email|e_mail|phone|mobile|name|address|contact|identity|passport|tc_?kimlik)/i;
const riskyClaim =
  /\b(diagnos(?:e|is)|treatment|medical advice|legal advice|lawsuit|attorney|tax advice|investment advice|guaranteed return|guaranteed profit|guaranteed admission)\b/i;

const cleanScalar = (value: unknown, maxLength: number) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const compact = value
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (
    !compact ||
    /\S+@\S+\.\S+/.test(compact) ||
    /\+?\d[\d\s().-]{7,}\d/.test(compact)
  )
    return null;
  return compact.slice(0, maxLength);
};

export class UnsafeResultInputError extends Error {
  constructor() {
    super("unsafe_result_domain");
  }
}

export function minimizeResultInputs(
  definition: ResultTemplateDefinition,
  raw: unknown,
) {
  const record =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const minimized: Record<string, string | number | boolean> = {};
  for (const input of definition.inputs) {
    if (piiKey.test(input.key)) continue;
    const value = cleanScalar(record[input.key], input.maxLength);
    if (value !== null) minimized[input.key] = value;
  }
  if (Object.values(minimized).some((value) => riskyClaim.test(String(value))))
    throw new UnsafeResultInputError();
  return minimized;
}

const valueFor = (
  definition: ResultTemplateDefinition,
  inputs: Record<string, string | number | boolean>,
  key: string,
) => {
  const field = definition.inputs.find((item) => item.key === key);
  const value = inputs[key];
  return value === undefined
    ? null
    : `${field?.label ?? key}: ${String(value)}`;
};

function buildSections(
  definition: ResultTemplateDefinition,
  inputs: Record<string, string | number | boolean>,
): ResultSection[] {
  const present = definition.inputs
    .map((field) => valueFor(definition, inputs, field.key))
    .filter((value): value is string => Boolean(value));
  const missing = definition.inputs
    .filter((field) => inputs[field.key] === undefined)
    .map((field) => field.label);
  const nextByVertical = {
    agency_consulting: [
      "Confirm the desired outcome and how it will be measured.",
      "Review the current process with a qualified consultant.",
      "Agree on one reversible next experiment; do not treat this as an ROI promise.",
    ],
    b2b_manufacturer: [
      "Confirm the technical specification and required standards.",
      "Request authoritative price, capacity, stock and lead-time verification.",
      "Document the procurement owner and approval stage.",
    ],
    education: [
      "Confirm program prerequisites with an authorized advisor.",
      "Compare the expected weekly effort with the available study time.",
      "Verify admissions, fees and outcomes from official program sources.",
    ],
  }[definition.vertical];
  const bodies = [
    {
      body: present.length
        ? "This is a structured summary of the information you supplied."
        : "No usable non-personal input was supplied yet.",
      items: present.length
        ? present
        : ["Add the required details to make this snapshot useful."],
    },
    {
      body: missing.length
        ? "These unanswered items limit how specific the result can be."
        : "All template inputs needed for this snapshot are present.",
      items: missing.length
        ? missing.map((label) => `Confirm ${label}.`)
        : ["No template input is currently missing."],
    },
    {
      body: "Use these as discussion prompts, not as authoritative commitments.",
      items: nextByVertical,
    },
  ];
  return definition.sections.map((section, index) => ({
    ...section,
    ...bodies[index]!,
  }));
}

export async function generateInstantResult(input: {
  definition: ResultTemplateDefinition;
  rawInputs: unknown;
  narrative?: (
    facts: Readonly<Record<string, string | number | boolean>>,
  ) => Promise<string>;
}): Promise<GeneratedInstantResult> {
  const minimizedInputs = minimizeResultInputs(
    input.definition,
    input.rawInputs,
  );
  const missingRequired = input.definition.inputs.filter(
    (field) => field.required && minimizedInputs[field.key] === undefined,
  );
  const sections = buildSections(input.definition, minimizedInputs);
  const fallback = missingRequired.length
    ? `This result is intentionally limited because ${missingRequired.map((item) => item.label).join(" and ")} ${missingRequired.length === 1 ? "is" : "are"} missing.`
    : "Your answers are organized below into a consistent snapshot and a short, reversible next-step checklist.";
  let narrative = fallback;
  if (input.narrative) {
    try {
      const candidate = (await input.narrative(minimizedInputs))
        .trim()
        .slice(0, 4000);
      if (candidate && !riskyClaim.test(candidate)) narrative = candidate;
    } catch {
      // The deterministic result remains available when an AI provider fails.
    }
  }
  const assumptions = missingRequired.length
    ? missingRequired.map(
        (field) => `${field.label} was not provided; no value was inferred.`,
      )
    : ["No missing required value was inferred."];
  const structureHash = createHash("sha256")
    .update(
      JSON.stringify({
        contractVersion: input.definition.contractVersion,
        vertical: input.definition.vertical,
        sectionIds: sections.map((section) => section.id),
        inputKeys: Object.keys(minimizedInputs).sort(),
      }),
    )
    .digest("hex");
  return {
    vertical: input.definition.vertical,
    title: input.definition.title,
    sections,
    narrative,
    assumptions,
    sources: [
      { label: "Answers supplied in this session", kind: "visitor" },
      {
        label: `${input.definition.title} published template`,
        kind: "template",
      },
    ],
    disclaimer: input.definition.disclaimer,
    structureHash,
    minimizedInputs,
  };
}
