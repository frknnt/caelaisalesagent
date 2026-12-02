export type ResultVertical =
  "agency_consulting" | "b2b_manufacturer" | "education";

export type ResultInput = {
  key: string;
  label: string;
  required: boolean;
  maxLength: number;
};

export type ResultSectionDefinition = {
  id: string;
  title: string;
};

export type ResultTemplateDefinition = {
  contractVersion: 1;
  vertical: ResultVertical;
  title: string;
  description: string;
  inputs: ResultInput[];
  sections: ResultSectionDefinition[];
  disclaimer: string;
};

export type ResultSection = ResultSectionDefinition & {
  body: string;
  items: string[];
};

export type ResultSource = {
  label: string;
  kind: "visitor" | "template";
};

export type InstantResult = {
  id: string;
  sessionId: string;
  templateKey: string;
  templateName: string;
  vertical: ResultVertical;
  title: string;
  sections: ResultSection[];
  narrative: string;
  assumptions: string[];
  sources: ResultSource[];
  disclaimer: string;
  structureHash: string;
  createdAt: string;
};

export type GeneratedInstantResult = Omit<
  InstantResult,
  "id" | "sessionId" | "templateKey" | "templateName" | "createdAt"
> & {
  minimizedInputs: Record<string, string | number | boolean>;
};

export function validateResultTemplateDefinition(
  value: unknown,
): ResultTemplateDefinition | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Partial<ResultTemplateDefinition>;
  if (
    item.contractVersion !== 1 ||
    !["agency_consulting", "b2b_manufacturer", "education"].includes(
      String(item.vertical),
    ) ||
    typeof item.title !== "string" ||
    typeof item.description !== "string" ||
    typeof item.disclaimer !== "string" ||
    item.disclaimer.length < 10 ||
    !Array.isArray(item.inputs) ||
    item.inputs.length < 2 ||
    !Array.isArray(item.sections) ||
    item.sections.length < 2
  )
    return null;
  if (
    !item.inputs.every(
      (input) =>
        input &&
        typeof input.key === "string" &&
        /^[a-z][a-z0-9_]{1,63}$/.test(input.key) &&
        typeof input.label === "string" &&
        typeof input.required === "boolean" &&
        Number.isInteger(input.maxLength) &&
        input.maxLength >= 1 &&
        input.maxLength <= 500,
    ) ||
    !item.sections.every(
      (section) =>
        section &&
        typeof section.id === "string" &&
        /^[a-z][a-z0-9_-]{1,63}$/.test(section.id) &&
        typeof section.title === "string" &&
        section.title.length > 1,
    )
  )
    return null;
  return item as ResultTemplateDefinition;
}
