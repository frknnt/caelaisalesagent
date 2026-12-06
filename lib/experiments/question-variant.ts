import type { QuestionVariantConfig } from "./types";

const CONFIG_KEYS = ["label", "helpText", "placeholder"] as const;

/** Server-side guard mirroring `experiment_variant_config_invalid` in the DB. */
export function parseQuestionVariantConfig(
  value: unknown,
): QuestionVariantConfig | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const result: QuestionVariantConfig = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!(CONFIG_KEYS as readonly string[]).includes(key)) return null;
    if (typeof raw !== "string") return null;
    const text = raw.trim();
    if (text.length < 1 || text.length > 240) return null;
    result[key as (typeof CONFIG_KEYS)[number]] = text;
  }
  return result;
}

/**
 * Applies a served variant to the target question only. Other questions,
 * validation rules and consent fields stay exactly as published.
 */
export function applyQuestionVariant<
  T extends {
    key: string;
    label: string;
    helpText?: string;
    placeholder?: string;
  },
>(fields: readonly T[], targetFieldKey: string, config: QuestionVariantConfig) {
  return fields.map((field) =>
    field.key === targetFieldKey
      ? {
          ...field,
          ...(config.label ? { label: config.label } : {}),
          ...(config.helpText ? { helpText: config.helpText } : {}),
          ...(config.placeholder ? { placeholder: config.placeholder } : {}),
        }
      : field,
  );
}
