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
    return { ok: false, errors: ["Şema bir nesne olmalıdır."] };
  const schema = input as Partial<ConversionSchemaDefinition>;
  if (schema.contractVersion !== 1)
    errors.push("Desteklenmeyen sözleşme sürümü.");
  if (!text(schema.title, 120))
    errors.push("Başlık zorunludur (en fazla 120 karakter).");
  if (
    !Array.isArray(schema.steps) ||
    schema.steps.length < 1 ||
    schema.steps.length > 12
  )
    errors.push("1 ile 12 arasında adım kullanın.");
  if (
    !Array.isArray(schema.fields) ||
    schema.fields.length < 1 ||
    schema.fields.length > 100
  )
    errors.push("1 ile 100 arasında alan kullanın.");

  const fields = Array.isArray(schema.fields) ? schema.fields : [];
  const fieldIds = new Set<string>();
  for (const candidate of fields) {
    if (!record(candidate)) {
      errors.push("Her alan bir nesne olmalıdır.");
      continue;
    }
    const field = candidate as Partial<ConversionField>;
    const fieldId = typeof field.id === "string" ? field.id : "unknown";
    if (!idPattern.test(fieldId) || fieldIds.has(fieldId))
      errors.push(`Geçersiz veya yinelenen alan kimliği: ${fieldId}`);
    fieldIds.add(fieldId);
    if (
      typeof field.type !== "string" ||
      !FIELD_TYPES.includes(field.type as FieldType)
    )
      errors.push(`Desteklenmeyen alan türü: ${String(field.type)}`);
    if (!text(field.label, 120))
      errors.push(`${fieldId} alanı için etiket gerekir.`);
    if (typeof field.required !== "boolean")
      errors.push(`${fieldId} alanı için zorunluluk bilgisi gerekir.`);
    if (
      (field.type === "select" || field.type === "multi") &&
      (!Array.isArray(field.options) || field.options.length < 1)
    )
      errors.push(`${fieldId} alanı için seçenek gerekir.`);
    if (field.options !== undefined && !Array.isArray(field.options)) {
      errors.push(`${fieldId} alanında geçersiz seçenekler var.`);
    } else if (field.options) {
      const values = new Set<string>();
      for (const option of field.options) {
        if (!record(option)) {
          errors.push(`${fieldId} alanında geçersiz bir seçenek var.`);
          continue;
        }
        const optionValue =
          typeof option.value === "string" ? option.value : "";
        if (
          !idPattern.test(optionValue) ||
          values.has(optionValue) ||
          !text(option.label, 80)
        )
          errors.push(`${fieldId} alanında geçersiz bir seçenek var.`);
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
        `${fieldId} izin alanı için amaç, metin ve metin sürümü gerekir.`,
      );
    if (
      field.type === "file" &&
      (!record(field.validations) ||
        typeof field.validations.maxFileBytes !== "number" ||
        !Array.isArray(field.validations.allowedMimeTypes) ||
        !field.validations.allowedMimeTypes.length)
    )
      errors.push(
        `${fieldId} dosya alanı için boyut ve MIME sınırları gerekir.`,
      );
    if (field.conditions !== undefined && !Array.isArray(field.conditions))
      errors.push(`${fieldId} alanında geçersiz koşullar var.`);
    for (const condition of Array.isArray(field.conditions)
      ? field.conditions
      : []) {
      if (!record(condition)) {
        errors.push(`${fieldId} alanında geçersiz bir koşul var.`);
        continue;
      }
      if (!fieldIds.has(condition.fieldId) || condition.fieldId === fieldId)
        errors.push(
          `${fieldId} alanının koşulu daha önceki bir alana başvurmalıdır.`,
        );
      if (
        condition.operator !== "is_set" &&
        typeof condition.value !== "string"
      )
        errors.push(`${fieldId} alanının koşulu için bir değer gerekir.`);
    }
    const validation = record(field.validations)
      ? field.validations
      : undefined;
    if (field.validations !== undefined && !validation)
      errors.push(`${fieldId} alanında geçersiz doğrulama kuralları var.`);
    if (
      validation?.minLength != null &&
      (!Number.isInteger(validation.minLength) || validation.minLength < 0)
    )
      errors.push(`${fieldId} alanında geçersiz en az uzunluk değeri var.`);
    if (
      validation?.maxLength != null &&
      (!Number.isInteger(validation.maxLength) || validation.maxLength < 1)
    )
      errors.push(`${fieldId} alanında geçersiz en fazla uzunluk değeri var.`);
    if (
      validation?.min != null &&
      (typeof validation.min !== "number" || !Number.isFinite(validation.min))
    )
      errors.push(`${fieldId} alanında geçersiz alt sınır var.`);
    if (
      validation?.max != null &&
      (typeof validation.max !== "number" || !Number.isFinite(validation.max))
    )
      errors.push(`${fieldId} alanında geçersiz üst sınır var.`);
    if (
      validation?.maxFileBytes != null &&
      (!Number.isInteger(validation.maxFileBytes) ||
        validation.maxFileBytes < 1 ||
        validation.maxFileBytes > 52_428_800)
    )
      errors.push(`${fieldId} alanında geçersiz dosya boyutu sınırı var.`);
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
      errors.push(`${fieldId} alanında geçersiz MIME türleri var.`);
    if (validation?.pattern) {
      try {
        if (
          typeof validation.pattern !== "string" ||
          validation.pattern.length > 200
        )
          throw new Error("invalid pattern");
        new RegExp(validation.pattern);
      } catch {
        errors.push(`${fieldId} alanında geçersiz bir desen var.`);
      }
    }
    if (
      validation?.minLength != null &&
      validation?.maxLength != null &&
      validation.minLength > validation.maxLength
    )
      errors.push(
        `${fieldId} alanında en az uzunluk, en fazla uzunluğu aşıyor.`,
      );
    if (
      validation?.min != null &&
      validation?.max != null &&
      validation.min > validation.max
    )
      errors.push(`${fieldId} alanında alt sınır, üst sınırı aşıyor.`);
  }

  const placed = new Set<string>();
  const stepIds = new Set<string>();
  for (const candidate of Array.isArray(schema.steps) ? schema.steps : []) {
    if (!record(candidate)) {
      errors.push("Her adım bir nesne olmalıdır.");
      continue;
    }
    const step = candidate as {
      id?: string;
      title?: string;
      fieldIds?: unknown[];
    };
    const stepId = typeof step.id === "string" ? step.id : "unknown";
    if (!idPattern.test(stepId) || stepIds.has(stepId) || !text(step.title, 80))
      errors.push("Her adım için benzersiz bir kimlik ve başlık gerekir.");
    stepIds.add(stepId);
    if (!Array.isArray(step.fieldIds) || step.fieldIds.length < 1)
      errors.push(`${stepId} adımı boş.`);
    for (const fieldId of step.fieldIds ?? []) {
      const placedId = typeof fieldId === "string" ? fieldId : "unknown";
      if (!fieldIds.has(placedId) || placed.has(placedId))
        errors.push(
          `${placedId} alanı eksik veya birden fazla kez yerleştirilmiş.`,
        );
      placed.add(placedId);
    }
  }
  if (placed.size !== fieldIds.size)
    errors.push("Her alan tam olarak bir adımda yer almalıdır.");
  const action = schema.successAction;
  if (
    !record(action) ||
    !["message", "redirect", "handoff"].includes(String(action.type))
  )
    errors.push("Bir başarı işlemi seçin.");
  else if (action.type === "redirect") {
    try {
      const url = new URL(action.url);
      if (url.protocol !== "https:")
        errors.push("Yönlendirme HTTPS kullanmalıdır.");
    } catch {
      errors.push("Yönlendirme adresi geçersiz.");
    }
  } else if (!text(action.message, 500))
    errors.push("Başarı mesajı zorunludur.");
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
    return { ok: false, errors: { _form: "Gönderim bir nesne olmalıdır." } };
  const raw = payload as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const answers: ConversionAnswers = {};
  const known = new Set(schema.fields.map((field) => field.id));
  for (const key of Object.keys(raw))
    if (!known.has(key)) errors[key] = "Bilinmeyen alan.";
  for (const field of schema.fields) {
    if (!isFieldVisible(field, raw as ConversionAnswers)) {
      if (raw[field.id] !== undefined)
        errors[field.id] = "Gizli alan gönderilmemelidir.";
      continue;
    }
    const value = raw[field.id];
    const empty =
      value === undefined ||
      value === "" ||
      (Array.isArray(value) && value.length === 0) ||
      value === false;
    if (empty) {
      if (field.required) errors[field.id] = "Bu alan zorunludur.";
      continue;
    }
    const validation = field.validations ?? {};
    if (
      ["text", "textarea", "email", "phone", "date", "select"].includes(
        field.type,
      )
    ) {
      if (typeof value !== "string") {
        errors[field.id] = "Metin bekleniyor.";
        continue;
      }
      if (validation.minLength != null && value.length < validation.minLength)
        errors[field.id] = "Değer çok kısa.";
      if (validation.maxLength != null && value.length > validation.maxLength)
        errors[field.id] = "Değer çok uzun.";
      if (field.type === "email" && !emailPattern.test(value))
        errors[field.id] = "Geçersiz e-posta adresi.";
      if (field.type === "phone" && !phonePattern.test(value))
        errors[field.id] = "Geçersiz telefon numarası.";
      if (
        field.type === "date" &&
        (!datePattern.test(value) ||
          Number.isNaN(Date.parse(`${value}T00:00:00Z`)))
      )
        errors[field.id] = "Geçersiz tarih.";
      if (
        field.type === "select" &&
        !field.options?.some((option) => option.value === value)
      )
        errors[field.id] = "Geçersiz seçenek.";
      if (validation.pattern && !new RegExp(validation.pattern).test(value))
        errors[field.id] = "Geçersiz biçim.";
    } else if (field.type === "number") {
      if (typeof value !== "number" || !Number.isFinite(value))
        errors[field.id] = "Sayı bekleniyor.";
      else if (
        (validation.min != null && value < validation.min) ||
        (validation.max != null && value > validation.max)
      )
        errors[field.id] = "Sayı izin verilen aralığın dışında.";
    } else if (field.type === "multi") {
      if (
        !Array.isArray(value) ||
        value.some(
          (item) =>
            typeof item !== "string" ||
            !field.options?.some((option) => option.value === item),
        )
      )
        errors[field.id] = "Geçersiz seçenekler.";
    } else if (field.type === "consent") {
      if (value !== true) errors[field.id] = "İzin açıkça kabul edilmelidir.";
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
        errors[field.id] = "Geçersiz dosya bilgisi.";
      else if (
        file.size <= 0 ||
        file.size > (validation.maxFileBytes ?? 0) ||
        !validation.allowedMimeTypes?.includes(file.mimeType)
      )
        errors[field.id] = "Bu dosyaya izin verilmiyor.";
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
  title: "Nitelikli müşteri",
  steps: [
    {
      id: "contact_step",
      title: "İletişim",
      fieldIds: ["full_name", "work_email"],
    },
    {
      id: "needs_step",
      title: "İhtiyaçlar",
      fieldIds: ["interest", "details", "attachment", "marketing_consent"],
    },
  ],
  fields: [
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
    {
      id: "interest",
      type: "select",
      label: "Neyle ilgileniyorsunuz?",
      required: true,
      options: [
        { value: "demo", label: "Ürün demosu" },
        { value: "pricing", label: "Fiyatlandırma" },
      ],
    },
    {
      id: "details",
      type: "textarea",
      label: "Biraz daha bilgi verin",
      required: true,
      conditions: [{ fieldId: "interest", operator: "equals", value: "demo" }],
      validations: { maxLength: 1000 },
    },
    {
      id: "attachment",
      type: "file",
      label: "Özet dosya (isteğe bağlı)",
      required: false,
      validations: {
        maxFileBytes: 5_000_000,
        allowedMimeTypes: ["application/pdf", "text/plain"],
      },
    },
    {
      id: "marketing_consent",
      type: "consent",
      label: "Pazarlama izni",
      required: true,
      consent: {
        purpose: "marketing",
        text: "İlgili ürün güncellemelerini almayı kabul ediyorum.",
        textVersion: "marketing-v1",
      },
    },
  ],
  successAction: {
    type: "message",
    message: "Teşekkürler. Bir temsilci sizinle iletişime geçecek.",
  },
};
