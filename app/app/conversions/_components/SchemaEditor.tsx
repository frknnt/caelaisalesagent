"use client";

import { useMemo, useState } from "react";

import {
  FIELD_TYPES,
  leadTemplate,
  type ConversionField,
  type ConversionSchemaDefinition,
  type FieldType,
} from "@/lib/conversion-schema/types";

const input =
  "focus-ring border-line mt-2 min-h-11 w-full rounded-xl border bg-paper px-4 py-3 text-sm disabled:bg-mist";

const fieldTypeLabels: Record<FieldType, string> = {
  text: "metin",
  textarea: "uzun metin",
  email: "e-posta",
  phone: "telefon",
  number: "sayı",
  select: "seçim",
  multi: "çoklu seçim",
  date: "tarih",
  file: "dosya",
  consent: "onay",
};

function cloneTemplate() {
  return structuredClone(leadTemplate);
}

function nextId(type: FieldType, fields: ConversionField[]) {
  let index = fields.length + 1;
  while (fields.some((field) => field.id === `${type}_${index}`)) index += 1;
  return `${type}_${index}`;
}

function newField(type: FieldType, fields: ConversionField[]): ConversionField {
  const common = {
    id: nextId(type, fields),
    type,
    label: `Yeni ${fieldTypeLabels[type]} alanı`,
    required: false,
  } as ConversionField;
  if (type === "select" || type === "multi")
    return { ...common, options: [{ value: "option_1", label: "Seçenek 1" }] };
  if (type === "file")
    return {
      ...common,
      validations: {
        maxFileBytes: 5_000_000,
        allowedMimeTypes: ["application/pdf"],
      },
    };
  if (type === "consent")
    return {
      ...common,
      required: true,
      consent: {
        purpose: "marketing",
        text: "Belirtilen amacı kabul ediyorum.",
        textVersion: "v1",
      },
    };
  return common;
}

function optionalNumber(value: string) {
  return value === "" ? undefined : Number(value);
}

type FieldValidations = NonNullable<ConversionField["validations"]>;

function withValidation(
  current: FieldValidations | undefined,
  key: keyof FieldValidations,
  value: FieldValidations[keyof FieldValidations] | undefined,
) {
  const next = { ...current } as Record<string, unknown>;
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next as FieldValidations;
}

export function SchemaEditor({
  initial,
  disabled = false,
}: {
  initial?: ConversionSchemaDefinition | null;
  disabled?: boolean;
}) {
  const [schema, setSchema] = useState<ConversionSchemaDefinition>(() =>
    initial ? structuredClone(initial) : cloneTemplate(),
  );
  const [preview, setPreview] = useState(false);
  const serialized = useMemo(() => JSON.stringify(schema), [schema]);
  const updateField = (id: string, patch: Partial<ConversionField>) =>
    setSchema((current) => ({
      ...current,
      fields: current.fields.map((field) =>
        field.id === id ? ({ ...field, ...patch } as ConversionField) : field,
      ),
    }));
  const move = (stepId: string, fieldId: string, direction: -1 | 1) =>
    setSchema((current) => ({
      ...current,
      steps: current.steps.map((step) => {
        if (step.id !== stepId) return step;
        const ids = [...step.fieldIds];
        const from = ids.indexOf(fieldId);
        const to = from + direction;
        if (from < 0 || to < 0 || to >= ids.length) return step;
        const moving = ids[from];
        const displaced = ids[to];
        if (!moving || !displaced) return step;
        ids[from] = displaced;
        ids[to] = moving;
        return { ...step, fieldIds: ids };
      }),
    }));
  const addField = (type: FieldType) =>
    setSchema((current) => {
      const field = newField(type, current.fields);
      const steps = current.steps.map((step, index) =>
        index === current.steps.length - 1
          ? { ...step, fieldIds: [...step.fieldIds, field.id] }
          : step,
      );
      return { ...current, fields: [...current.fields, field], steps };
    });

  return (
    <fieldset
      disabled={disabled}
      className="grid min-w-0 gap-6 disabled:opacity-70"
    >
      <input type="hidden" name="schemaJson" value={serialized} />
      <label className="grid gap-1 text-sm font-medium">
        Form başlığı
        <input
          className={input}
          value={schema.title}
          onChange={(event) =>
            setSchema({ ...schema, title: event.target.value })
          }
        />
      </label>
      <div className="flex flex-wrap gap-2" aria-label="Alan ekle">
        {FIELD_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            className="border-line focus-ring min-h-11 rounded-full border bg-mist px-4 text-sm font-semibold"
            onClick={() => addField(type)}
          >
            + {fieldTypeLabels[type]}
          </button>
        ))}
      </div>
      <div className="grid min-w-0 gap-5">
        {schema.steps.map((step, stepIndex) => (
          <section
            key={step.id}
            className="border-line min-w-0 rounded-[1.25rem] border bg-mist p-4 sm:p-5"
            aria-labelledby={`${step.id}-title`}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <label className="font-medium">
                Adım {stepIndex + 1}
                <input
                  id={`${step.id}-title`}
                  className={`${input} mt-1`}
                  value={step.title}
                  onChange={(event) =>
                    setSchema({
                      ...schema,
                      steps: schema.steps.map((item) =>
                        item.id === step.id
                          ? { ...item, title: event.target.value }
                          : item,
                      ),
                    })
                  }
                />
              </label>
              {schema.steps.length > 1 ? (
                <button
                  type="button"
                  className="text-link min-h-11"
                  onClick={() =>
                    setSchema({
                      ...schema,
                      steps: schema.steps.filter((item) => item.id !== step.id),
                      fields: schema.fields.filter(
                        (field) => !step.fieldIds.includes(field.id),
                      ),
                    })
                  }
                >
                  Adımı kaldır
                </button>
              ) : null}
            </div>
            <ol className="grid gap-3">
              {step.fieldIds.map((fieldId, fieldIndex) => {
                const field = schema.fields.find(
                  (item) => item.id === fieldId,
                )!;
                return (
                  <li
                    key={field.id}
                    className="border-line min-w-0 rounded-2xl border bg-paper p-4"
                  >
                    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_12rem]">
                      <label className="grid gap-1 text-sm font-medium">
                        Etiket
                        <input
                          className={input}
                          value={field.label}
                          onChange={(event) =>
                            updateField(field.id, { label: event.target.value })
                          }
                        />
                      </label>
                      <label className="grid gap-1 text-sm font-medium">
                        Alan kimliği
                        <input
                          className={input}
                          value={field.id}
                          readOnly
                          aria-readonly="true"
                        />
                      </label>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
                      <span className="rounded-full bg-violet-soft px-3 py-1 text-violet-ink">
                        {fieldTypeLabels[field.type]}
                      </span>
                      <label className="flex min-h-11 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={field.required}
                          onChange={(event) =>
                            updateField(field.id, {
                              required: event.target.checked,
                            })
                          }
                        />
                        Zorunlu
                      </label>
                      <button
                        type="button"
                        className="text-link min-h-11"
                        disabled={fieldIndex === 0}
                        onClick={() => move(step.id, field.id, -1)}
                      >
                        Yukarı taşı
                      </button>
                      <button
                        type="button"
                        className="text-link min-h-11"
                        disabled={fieldIndex === step.fieldIds.length - 1}
                        onClick={() => move(step.id, field.id, 1)}
                      >
                        Aşağı taşı
                      </button>
                      <label className="flex min-h-11 items-center gap-2">
                        Adım
                        <select
                          className="border-line focus-ring min-h-11 rounded-xl border bg-paper px-3"
                          value={step.id}
                          onChange={(event) =>
                            setSchema({
                              ...schema,
                              steps: schema.steps.map((item) => ({
                                ...item,
                                fieldIds:
                                  item.id === event.target.value
                                    ? [...item.fieldIds, field.id]
                                    : item.fieldIds.filter(
                                        (id) => id !== field.id,
                                      ),
                              })),
                            })
                          }
                        >
                          {schema.steps.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        className="text-link min-h-11 text-rose-ink"
                        onClick={() =>
                          setSchema({
                            ...schema,
                            fields: schema.fields.filter(
                              (item) => item.id !== field.id,
                            ),
                            steps: schema.steps.map((item) => ({
                              ...item,
                              fieldIds: item.fieldIds.filter(
                                (id) => id !== field.id,
                              ),
                            })),
                          })
                        }
                      >
                        Kaldır
                      </button>
                    </div>
                    {field.type === "select" || field.type === "multi" ? (
                      <label className="mt-3 grid gap-1 text-sm font-medium">
                        Seçenekler (her satıra bir tane: değer | etiket)
                        <textarea
                          className={`${input} min-h-24`}
                          value={(field.options ?? [])
                            .map(
                              (option) => `${option.value} | ${option.label}`,
                            )
                            .join("\n")}
                          onChange={(event) =>
                            updateField(field.id, {
                              options: event.target.value
                                .split("\n")
                                .filter(Boolean)
                                .map((line) => {
                                  const [value, label] = line
                                    .split("|")
                                    .map((part) => part.trim());
                                  return {
                                    value: value ?? "",
                                    label: label || value || "",
                                  };
                                }),
                            })
                          }
                        />
                      </label>
                    ) : null}
                    {["text", "textarea", "email", "phone"].includes(
                      field.type,
                    ) ? (
                      <div className="mt-3 grid gap-3 md:grid-cols-3">
                        <label className="grid gap-1 text-sm font-medium">
                          En az uzunluk
                          <input
                            className={input}
                            type="number"
                            min="0"
                            value={field.validations?.minLength ?? ""}
                            onChange={(event) =>
                              updateField(field.id, {
                                validations: withValidation(
                                  field.validations,
                                  "minLength",
                                  optionalNumber(event.target.value),
                                ),
                              })
                            }
                          />
                        </label>
                        <label className="grid gap-1 text-sm font-medium">
                          En fazla uzunluk
                          <input
                            className={input}
                            type="number"
                            min="1"
                            value={field.validations?.maxLength ?? ""}
                            onChange={(event) =>
                              updateField(field.id, {
                                validations: withValidation(
                                  field.validations,
                                  "maxLength",
                                  optionalNumber(event.target.value),
                                ),
                              })
                            }
                          />
                        </label>
                        <label className="grid gap-1 text-sm font-medium">
                          Desen (isteğe bağlı)
                          <input
                            className={input}
                            value={field.validations?.pattern ?? ""}
                            onChange={(event) =>
                              updateField(field.id, {
                                validations: withValidation(
                                  field.validations,
                                  "pattern",
                                  event.target.value || undefined,
                                ),
                              })
                            }
                          />
                        </label>
                      </div>
                    ) : null}
                    {field.type === "number" ? (
                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        <label className="grid gap-1 text-sm font-medium">
                          En az değer
                          <input
                            className={input}
                            type="number"
                            value={field.validations?.min ?? ""}
                            onChange={(event) =>
                              updateField(field.id, {
                                validations: withValidation(
                                  field.validations,
                                  "min",
                                  optionalNumber(event.target.value),
                                ),
                              })
                            }
                          />
                        </label>
                        <label className="grid gap-1 text-sm font-medium">
                          En fazla değer
                          <input
                            className={input}
                            type="number"
                            value={field.validations?.max ?? ""}
                            onChange={(event) =>
                              updateField(field.id, {
                                validations: withValidation(
                                  field.validations,
                                  "max",
                                  optionalNumber(event.target.value),
                                ),
                              })
                            }
                          />
                        </label>
                      </div>
                    ) : null}
                    {field.type === "file" ? (
                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        <label className="grid gap-1 text-sm font-medium">
                          En fazla dosya baytı
                          <input
                            className={input}
                            type="number"
                            min="1"
                            max="52428800"
                            value={field.validations?.maxFileBytes ?? ""}
                            onChange={(event) =>
                              updateField(field.id, {
                                validations: withValidation(
                                  field.validations,
                                  "maxFileBytes",
                                  optionalNumber(event.target.value),
                                ),
                              })
                            }
                          />
                        </label>
                        <label className="grid gap-1 text-sm font-medium">
                          İzin verilen MIME türleri (virgülle ayırın)
                          <input
                            className={input}
                            value={
                              field.validations?.allowedMimeTypes?.join(", ") ??
                              ""
                            }
                            onChange={(event) =>
                              updateField(field.id, {
                                validations: withValidation(
                                  field.validations,
                                  "allowedMimeTypes",
                                  event.target.value
                                    .split(",")
                                    .map((item) => item.trim())
                                    .filter(Boolean),
                                ),
                              })
                            }
                          />
                        </label>
                      </div>
                    ) : null}
                    {field.type === "consent" ? (
                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        <label className="grid gap-1 text-sm font-medium">
                          Amaç
                          <input
                            className={input}
                            value={field.consent?.purpose ?? ""}
                            onChange={(event) =>
                              updateField(field.id, {
                                consent: {
                                  purpose: event.target.value,
                                  text: field.consent?.text ?? "",
                                  textVersion:
                                    field.consent?.textVersion ?? "v1",
                                },
                              })
                            }
                          />
                        </label>
                        <label className="grid gap-1 text-sm font-medium">
                          Metin sürümü
                          <input
                            className={input}
                            value={field.consent?.textVersion ?? ""}
                            onChange={(event) =>
                              updateField(field.id, {
                                consent: {
                                  purpose: field.consent?.purpose ?? "",
                                  text: field.consent?.text ?? "",
                                  textVersion: event.target.value,
                                },
                              })
                            }
                          />
                        </label>
                        <label className="grid gap-1 text-sm font-medium md:col-span-2">
                          Onay metni
                          <textarea
                            className={`${input} min-h-20`}
                            value={field.consent?.text ?? ""}
                            onChange={(event) =>
                              updateField(field.id, {
                                consent: {
                                  purpose: field.consent?.purpose ?? "",
                                  text: event.target.value,
                                  textVersion:
                                    field.consent?.textVersion ?? "v1",
                                },
                              })
                            }
                          />
                        </label>
                      </div>
                    ) : null}
                    {field.type !== "consent" &&
                    schema.fields.findIndex((item) => item.id === field.id) >
                      0 ? (
                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        <label className="grid gap-1 text-sm font-medium">
                          Gösterme koşulu
                          <select
                            className={input}
                            value={field.conditions?.[0]?.fieldId ?? ""}
                            onChange={(event) =>
                              updateField(field.id, {
                                conditions: event.target.value
                                  ? [
                                      {
                                        fieldId: event.target.value,
                                        operator: "equals",
                                        value: "",
                                      },
                                    ]
                                  : [],
                              })
                            }
                          >
                            <option value="">Her zaman görünür</option>
                            {schema.fields
                              .slice(
                                0,
                                schema.fields.findIndex(
                                  (item) => item.id === field.id,
                                ),
                              )
                              .map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.label}
                                </option>
                              ))}
                          </select>
                        </label>
                        {field.conditions?.[0] ? (
                          <>
                            <label className="grid gap-1 text-sm font-medium">
                              Koşul
                              <select
                                className={input}
                                value={field.conditions[0].operator}
                                onChange={(event) => {
                                  const operator = event.target.value as
                                    | "equals"
                                    | "not_equals"
                                    | "contains"
                                    | "is_set";
                                  updateField(field.id, {
                                    conditions: field.conditions?.[0]
                                      ? [
                                          operator === "is_set"
                                            ? {
                                                fieldId:
                                                  field.conditions[0].fieldId,
                                                operator,
                                              }
                                            : {
                                                ...field.conditions[0],
                                                operator,
                                              },
                                        ]
                                      : [],
                                  });
                                }}
                              >
                                <option value="equals">Eşittir</option>
                                <option value="not_equals">
                                  Eşit değildir
                                </option>
                                <option value="contains">İçerir</option>
                                <option value="is_set">Yanıtlandı</option>
                              </select>
                            </label>
                            {field.conditions[0].operator !== "is_set" ? (
                              <label className="grid gap-1 text-sm font-medium">
                                Karşılaştırma değeri
                                <input
                                  className={input}
                                  value={field.conditions[0].value ?? ""}
                                  onChange={(event) =>
                                    updateField(field.id, {
                                      conditions: field.conditions?.[0]
                                        ? [
                                            {
                                              ...field.conditions[0],
                                              value: event.target.value,
                                            },
                                          ]
                                        : [],
                                    })
                                  }
                                />
                              </label>
                            ) : null}
                          </>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
      <button
        type="button"
        className="border-line focus-ring min-h-11 rounded-full border bg-paper px-4 text-sm font-semibold"
        onClick={() =>
          setSchema({
            ...schema,
            steps: [
              ...schema.steps,
              {
                id: `step_${schema.steps.length + 1}`,
                title: `Adım ${schema.steps.length + 1}`,
                fieldIds: [],
              },
            ],
          })
        }
      >
        Adım ekle
      </button>
      <section className="border-line rounded-[1.25rem] border p-4 sm:p-5">
        <h2 className="font-medium">Başarı aksiyonu</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-[12rem_1fr]">
          <select
            className={input}
            aria-label="Başarı aksiyonu"
            value={schema.successAction.type}
            onChange={(event) =>
              setSchema({
                ...schema,
                successAction:
                  event.target.value === "redirect"
                    ? { type: "redirect", url: "https://" }
                    : {
                        type: event.target.value as "message" | "handoff",
                        message: "Teşekkürler.",
                      },
              })
            }
          >
            <option value="message">Mesaj</option>
            <option value="redirect">Yönlendir</option>
            <option value="handoff">İnsan devri</option>
          </select>
          <input
            className={input}
            aria-label="Başarı aksiyonu değeri"
            value={
              schema.successAction.type === "redirect"
                ? schema.successAction.url
                : schema.successAction.message
            }
            onChange={(event) =>
              setSchema({
                ...schema,
                successAction:
                  schema.successAction.type === "redirect"
                    ? { ...schema.successAction, url: event.target.value }
                    : { ...schema.successAction, message: event.target.value },
              })
            }
          />
        </div>
      </section>
      <button
        type="button"
        className="focus-ring min-h-11 rounded-full border border-violet-ink px-4 text-sm font-semibold text-violet-ink"
        onClick={() => setPreview((value) => !value)}
      >
        {preview ? "Önizlemeyi kapat" : "Formu önizle"}
      </button>
      {preview ? (
        <section
          className="rounded-[1.25rem] border-2 border-violet-ink bg-paper p-5"
          aria-label="Form önizlemesi"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-ink">
            Önizleme · yalnızca taslak
          </p>
          <h2 className="mt-1 text-xl font-medium">{schema.title}</h2>
          {schema.steps.map((step) => (
            <div key={step.id} className="mt-5">
              <h3 className="font-medium">{step.title}</h3>
              <div className="mt-2 grid gap-3">
                {step.fieldIds.map((id) => {
                  const field = schema.fields.find((item) => item.id === id)!;
                  return (
                    <label key={id} className="grid gap-1 text-sm">
                      {field.label}
                      {field.required ? " *" : ""}
                      <input
                        disabled
                        className={input}
                        placeholder={fieldTypeLabels[field.type]}
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      ) : null}
    </fieldset>
  );
}
