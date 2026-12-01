export const FIELD_TYPES = [
  "text",
  "textarea",
  "email",
  "phone",
  "number",
  "select",
  "multi",
  "date",
  "file",
  "consent",
] as const;

export type FieldType = (typeof FIELD_TYPES)[number];
export type FieldOption = { value: string; label: string };
export type FieldCondition = {
  fieldId: string;
  operator: "equals" | "not_equals" | "contains" | "is_set";
  value?: string;
};

export type ConversionField = {
  id: string;
  type: FieldType;
  label: string;
  required: boolean;
  placeholder?: string;
  options?: FieldOption[];
  validations?: {
    minLength?: number;
    maxLength?: number;
    min?: number;
    max?: number;
    pattern?: string;
    maxFileBytes?: number;
    allowedMimeTypes?: string[];
  };
  conditions?: FieldCondition[];
  consent?: { purpose: string; text: string; textVersion: string };
};

export type ConversionSchemaDefinition = {
  contractVersion: 1;
  title: string;
  steps: { id: string; title: string; fieldIds: string[] }[];
  fields: ConversionField[];
  successAction:
    | { type: "message"; message: string }
    | { type: "redirect"; url: string }
    | { type: "handoff"; message: string };
};

export type FileAnswer = {
  storageObjectId: string;
  name: string;
  size: number;
  mimeType: string;
};

export type ConversionAnswers = Record<
  string,
  string | number | boolean | string[] | FileAnswer
>;

export type ConsentReceipt = {
  fieldId: string;
  purpose: string;
  textVersion: string;
  acceptedAt: string;
  source: string;
};

export type ValidationResult =
  | { ok: true; answers: ConversionAnswers; consents: ConsentReceipt[] }
  | { ok: false; errors: Record<string, string> };

const idPattern = /^[a-z][a-z0-9_]{1,49}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^\+?[0-9][0-9 ()-]{5,24}$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export function migrateSchemaDefinition(input: unknown): unknown {
  if (!input || typeof input !== "object" || Array.isArray(input)) return input;
  const legacy = input as Record<string, unknown>;
  if (legacy.contractVersion === 1) return input;
  if (
    legacy.contractVersion === undefined &&
    Array.isArray(legacy.fields) &&
    Array.isArray(legacy.steps) &&
    typeof legacy.successMessage === "string"
  ) {
    const { successMessage, ...rest } = legacy;
    return {
      ...rest,
      contractVersion: 1,
      successAction: { type: "message", message: successMessage },
    };
  }
  return input;
}

function text(value: unknown, max = 500) {
  return (
    typeof value === "string" && value.trim().length > 0 && value.length <= max
  );
}

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function validateSchemaDefinition(
  input: unknown,
):
  | { ok: true; value: ConversionSchemaDefinition }
  | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!input || typeof input !== "object" || Array.isArray(input))
    return { ok: false, errors: ["Schema must be an object."] };
  const schema = input as Partial<ConversionSchemaDefinition>;
  if (schema.contractVersion !== 1)
    errors.push("Unsupported contract version.");
  if (!text(schema.title, 120)) errors.push("Title is required (max 120).");
  if (
    !Array.isArray(schema.steps) ||
    schema.steps.length < 1 ||
    schema.steps.length > 12
  )
    errors.push("Use between 1 and 12 steps.");
  if (
    !Array.isArray(schema.fields) ||
    schema.fields.length < 1 ||
    schema.fields.length > 100
  )
    errors.push("Use between 1 and 100 fields.");

  const fields = Array.isArray(schema.fields) ? schema.fields : [];
  const fieldIds = new Set<string>();
  for (const candidate of fields) {
    if (!record(candidate)) {
      errors.push("Every field must be an object.");
      continue;
    }
    const field = candidate as Partial<ConversionField>;
    const fieldId = typeof field.id === "string" ? field.id : "unknown";
    if (!idPattern.test(fieldId) || fieldIds.has(fieldId))
      errors.push(`Invalid or duplicate field id: ${fieldId}`);
    fieldIds.add(fieldId);
    if (
      typeof field.type !== "string" ||
      !FIELD_TYPES.includes(field.type as FieldType)
    )
      errors.push(`Unsupported field type: ${String(field.type)}`);
    if (!text(field.label, 120)) errors.push(`Field ${fieldId} needs a label.`);
    if (typeof field.required !== "boolean")
      errors.push(`Field ${fieldId} needs a required flag.`);
    if (
      (field.type === "select" || field.type === "multi") &&
      (!Array.isArray(field.options) || field.options.length < 1)
    )
      errors.push(`Field ${fieldId} needs options.`);
    if (field.options !== undefined && !Array.isArray(field.options)) {
      errors.push(`Field ${fieldId} has invalid options.`);
    } else if (field.options) {
      const values = new Set<string>();
      for (const option of field.options) {
        if (!record(option)) {
          errors.push(`Field ${fieldId} has an invalid option.`);
          continue;
        }
        const optionValue =
          typeof option.value === "string" ? option.value : "";
        if (
          !idPattern.test(optionValue) ||
          values.has(optionValue) ||
          !text(option.label, 80)
        )
          errors.push(`Field ${fieldId} has an invalid option.`);
        values.add(optionValue);
      }
    }
    if (
      field.type === "consent" &&
      (!record(field.consent) ||
        !text(field.consent.purpose, 80) ||
        !text(field.consent.text, 1000) ||
        !text(field.consent.textVersion, 40))
    )
      errors.push(
        `Consent field ${fieldId} needs purpose, text and text version.`,
      );
    if (
      field.type === "file" &&
      (!record(field.validations) ||
        typeof field.validations.maxFileBytes !== "number" ||
        !Array.isArray(field.validations.allowedMimeTypes) ||
        !field.validations.allowedMimeTypes.length)
    )
      errors.push(`File field ${fieldId} needs size and MIME limits.`);
    if (field.conditions !== undefined && !Array.isArray(field.conditions))
      errors.push(`Field ${fieldId} has invalid conditions.`);
    for (const condition of Array.isArray(field.conditions)
      ? field.conditions
      : []) {
      if (!record(condition)) {
        errors.push(`Field ${fieldId} has an invalid condition.`);
        continue;
      }
      if (!fieldIds.has(condition.fieldId) || condition.fieldId === fieldId)
        errors.push(
          `Field ${fieldId} condition must reference an earlier field.`,
        );
      if (
        condition.operator !== "is_set" &&
        typeof condition.value !== "string"
      )
        errors.push(`Field ${fieldId} condition needs a value.`);
    }
    const validation = record(field.validations)
      ? field.validations
      : undefined;
    if (field.validations !== undefined && !validation)
      errors.push(`Field ${fieldId} has invalid validations.`);
    if (
      validation?.minLength != null &&
      (!Number.isInteger(validation.minLength) || validation.minLength < 0)
    )
      errors.push(`Field ${fieldId} has an invalid minLength.`);
    if (
      validation?.maxLength != null &&
      (!Number.isInteger(validation.maxLength) || validation.maxLength < 1)
    )
      errors.push(`Field ${fieldId} has an invalid maxLength.`);
    if (
      validation?.min != null &&
      (typeof validation.min !== "number" || !Number.isFinite(validation.min))
    )
      errors.push(`Field ${fieldId} has an invalid min.`);
    if (
      validation?.max != null &&
      (typeof validation.max !== "number" || !Number.isFinite(validation.max))
    )
      errors.push(`Field ${fieldId} has an invalid max.`);
    if (
      validation?.maxFileBytes != null &&
      (!Number.isInteger(validation.maxFileBytes) ||
        validation.maxFileBytes < 1 ||
        validation.maxFileBytes > 52_428_800)
    )
      errors.push(`Field ${fieldId} has an invalid file size limit.`);
    if (
      validation?.allowedMimeTypes != null &&
      (!Array.isArray(validation.allowedMimeTypes) ||
        validation.allowedMimeTypes.some(
          (mime) =>
            typeof mime !== "string" ||
            mime.length > 120 ||
            !/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(mime),
        ))
    )
      errors.push(`Field ${fieldId} has invalid MIME types.`);
    if (validation?.pattern) {
      try {
        if (
          typeof validation.pattern !== "string" ||
          validation.pattern.length > 200
        )
          throw new Error("invalid pattern");
        new RegExp(validation.pattern);
      } catch {
        errors.push(`Field ${fieldId} has an invalid pattern.`);
      }
    }
    if (
      validation?.minLength != null &&
      validation?.maxLength != null &&
      validation.minLength > validation.maxLength
    )
      errors.push(`Field ${fieldId} minLength exceeds maxLength.`);
    if (
      validation?.min != null &&
      validation?.max != null &&
      validation.min > validation.max
    )
      errors.push(`Field ${fieldId} min exceeds max.`);
  }

  const placed = new Set<string>();
  const stepIds = new Set<string>();
  for (const candidate of Array.isArray(schema.steps) ? schema.steps : []) {
    if (!record(candidate)) {
      errors.push("Every step must be an object.");
      continue;
    }
    const step = candidate as {
      id?: string;
      title?: string;
      fieldIds?: unknown[];
    };
    const stepId = typeof step.id === "string" ? step.id : "unknown";
    if (!idPattern.test(stepId) || stepIds.has(stepId) || !text(step.title, 80))
      errors.push("Every step needs a unique id and title.");
    stepIds.add(stepId);
    if (!Array.isArray(step.fieldIds) || step.fieldIds.length < 1)
      errors.push(`Step ${stepId} is empty.`);
    for (const fieldId of step.fieldIds ?? []) {
      const placedId = typeof fieldId === "string" ? fieldId : "unknown";
      if (!fieldIds.has(placedId) || placed.has(placedId))
        errors.push(`Field ${placedId} is missing or placed more than once.`);
      placed.add(placedId);
    }
  }
  if (placed.size !== fieldIds.size)
    errors.push("Every field must appear in exactly one step.");
  const action = schema.successAction;
  if (
    !record(action) ||
    !["message", "redirect", "handoff"].includes(String(action.type))
  )
    errors.push("Choose a success action.");
  else if (action.type === "redirect") {
    try {
      const url = new URL(action.url);
      if (url.protocol !== "https:") errors.push("Redirect must use HTTPS.");
    } catch {
      errors.push("Redirect URL is invalid.");
    }
  } else if (!text(action.message, 500))
    errors.push("Success message is required.");
  return errors.length
    ? { ok: false, errors }
    : { ok: true, value: schema as ConversionSchemaDefinition };
}

function conditionMatches(
  condition: FieldCondition,
  answers: ConversionAnswers,
) {
  const answer = answers[condition.fieldId];
  if (condition.operator === "is_set")
    return (
      answer !== undefined &&
      answer !== "" &&
      (!Array.isArray(answer) || answer.length > 0)
    );
  if (condition.operator === "contains")
    return Array.isArray(answer)
      ? answer.includes(condition.value ?? "")
      : String(answer ?? "").includes(condition.value ?? "");
  const equal = String(answer ?? "") === condition.value;
  return condition.operator === "equals" ? equal : !equal;
}

export function isFieldVisible(
  field: ConversionField,
  answers: ConversionAnswers,
) {
  return (field.conditions ?? []).every((condition) =>
    conditionMatches(condition, answers),
  );
}

export function validateSubmission(
  schema: ConversionSchemaDefinition,
  payload: unknown,
  context: { acceptedAt: string; source: string },
): ValidationResult {
  if (!payload || typeof payload !== "object" || Array.isArray(payload))
    return { ok: false, errors: { _form: "Payload must be an object." } };
  const raw = payload as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const answers: ConversionAnswers = {};
  const known = new Set(schema.fields.map((field) => field.id));
  for (const key of Object.keys(raw))
    if (!known.has(key)) errors[key] = "Unknown field.";
  for (const field of schema.fields) {
    if (!isFieldVisible(field, raw as ConversionAnswers)) {
      if (raw[field.id] !== undefined)
        errors[field.id] = "Hidden field must not be submitted.";
      continue;
    }
    const value = raw[field.id];
    const empty =
      value === undefined ||
      value === "" ||
      (Array.isArray(value) && value.length === 0) ||
      value === false;
    if (empty) {
      if (field.required) errors[field.id] = "This field is required.";
      continue;
    }
    const validation = field.validations ?? {};
    if (
      ["text", "textarea", "email", "phone", "date", "select"].includes(
        field.type,
      )
    ) {
      if (typeof value !== "string") {
        errors[field.id] = "Expected text.";
        continue;
      }
      if (validation.minLength != null && value.length < validation.minLength)
        errors[field.id] = "Value is too short.";
      if (validation.maxLength != null && value.length > validation.maxLength)
        errors[field.id] = "Value is too long.";
      if (field.type === "email" && !emailPattern.test(value))
        errors[field.id] = "Invalid email.";
      if (field.type === "phone" && !phonePattern.test(value))
        errors[field.id] = "Invalid phone.";
      if (
        field.type === "date" &&
        (!datePattern.test(value) ||
          Number.isNaN(Date.parse(`${value}T00:00:00Z`)))
      )
        errors[field.id] = "Invalid date.";
      if (
        field.type === "select" &&
        !field.options?.some((option) => option.value === value)
      )
        errors[field.id] = "Invalid option.";
      if (validation.pattern && !new RegExp(validation.pattern).test(value))
        errors[field.id] = "Invalid format.";
    } else if (field.type === "number") {
      if (typeof value !== "number" || !Number.isFinite(value))
        errors[field.id] = "Expected a number.";
      else if (
        (validation.min != null && value < validation.min) ||
        (validation.max != null && value > validation.max)
      )
        errors[field.id] = "Number is out of range.";
    } else if (field.type === "multi") {
      if (
        !Array.isArray(value) ||
        value.some(
          (item) =>
            typeof item !== "string" ||
            !field.options?.some((option) => option.value === item),
        )
      )
        errors[field.id] = "Invalid options.";
    } else if (field.type === "consent") {
      if (value !== true)
        errors[field.id] = "Consent must be explicitly accepted.";
    } else if (field.type === "file") {
      const file = value as Partial<FileAnswer>;
      if (
        !file ||
        typeof file !== "object" ||
        !text(file.storageObjectId, 200) ||
        !text(file.name, 255) ||
        typeof file.size !== "number" ||
        typeof file.mimeType !== "string"
      )
        errors[field.id] = "Invalid file descriptor.";
      else if (
        file.size <= 0 ||
        file.size > (validation.maxFileBytes ?? 0) ||
        !validation.allowedMimeTypes?.includes(file.mimeType)
      )
        errors[field.id] = "File is not allowed.";
    }
    if (!errors[field.id])
      answers[field.id] = value as ConversionAnswers[string];
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    answers,
    consents: schema.fields
      .filter((field) => field.type === "consent" && answers[field.id] === true)
      .map((field) => ({
        fieldId: field.id,
        purpose: field.consent!.purpose,
        textVersion: field.consent!.textVersion,
        acceptedAt: context.acceptedAt,
        source: context.source,
      })),
  };
}

export const leadTemplate: ConversionSchemaDefinition = {
  contractVersion: 1,
  title: "Qualified lead",
  steps: [
    {
      id: "contact_step",
      title: "Contact",
      fieldIds: ["full_name", "work_email"],
    },
    {
      id: "needs_step",
      title: "Needs",
      fieldIds: ["interest", "details", "attachment", "marketing_consent"],
    },
  ],
  fields: [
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
    {
      id: "interest",
      type: "select",
      label: "What are you interested in?",
      required: true,
      options: [
        { value: "demo", label: "Product demo" },
        { value: "pricing", label: "Pricing" },
      ],
    },
    {
      id: "details",
      type: "textarea",
      label: "Tell us more",
      required: true,
      conditions: [{ fieldId: "interest", operator: "equals", value: "demo" }],
      validations: { maxLength: 1000 },
    },
    {
      id: "attachment",
      type: "file",
      label: "Brief (optional)",
      required: false,
      validations: {
        maxFileBytes: 5_000_000,
        allowedMimeTypes: ["application/pdf", "text/plain"],
      },
    },
    {
      id: "marketing_consent",
      type: "consent",
      label: "Marketing permission",
      required: true,
      consent: {
        purpose: "marketing",
        text: "I agree to receive relevant product updates.",
        textVersion: "marketing-v1",
      },
    },
  ],
  successAction: {
    type: "message",
    message: "Thank you. A representative will follow up.",
  },
};
