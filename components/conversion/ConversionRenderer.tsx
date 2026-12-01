"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  isFieldVisible,
  type ConversionAnswers,
  type ConversionField,
  type ConversionSchemaDefinition,
} from "@/lib/conversion-schema/types";
import {
  completionMessage,
  conversionThemeStyle,
  type ConversionSurface,
  type ConversionTheme,
} from "@/lib/conversion-renderer/contract";

import styles from "./ConversionRenderer.module.css";

type Props = {
  schemaId: string;
  versionId: string;
  definition: ConversionSchemaDefinition;
  surface: ConversionSurface;
  theme: ConversionTheme;
};

type Errors = Record<string, string>;

function inputType(field: ConversionField) {
  if (field.type === "email") return "email";
  if (field.type === "phone") return "tel";
  if (field.type === "number") return "number";
  if (field.type === "date") return "date";
  return "text";
}

function normalizeValue(field: ConversionField, target: HTMLInputElement) {
  if (field.type === "number")
    return target.value === "" ? "" : Number(target.value);
  if (field.type === "consent") return target.checked;
  return target.value;
}

export function ConversionRenderer({
  schemaId,
  versionId,
  definition,
  surface,
  theme,
}: Props) {
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<ConversionAnswers>({});
  const [errors, setErrors] = useState<Errors>({});
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [opening, setOpening] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);
  const step = definition.steps[stepIndex]!;
  const fieldsById = useMemo(
    () => new Map(definition.fields.map((field) => [field.id, field])),
    [definition.fields],
  );
  const fields = step.fieldIds
    .map((id) => fieldsById.get(id))
    .filter((field): field is ConversionField => Boolean(field))
    .filter((field) => isFieldVisible(field, answers));

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/conversions/v1/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ schemaId, versionId, surface }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = (await response.json()) as { sessionId?: string };
        if (!response.ok || !body.sessionId) throw new Error("open_failed");
        setSessionId(body.sessionId);
      })
      .catch((error: unknown) => {
        if ((error as { name?: string }).name !== "AbortError")
          setErrors({
            _form:
              "The form could not be opened. Please refresh and try again.",
          });
      })
      .finally(() => setOpening(false));
    return () => controller.abort();
  }, [schemaId, surface, versionId]);

  function reportErrors(next: Errors, revealField = false) {
    if (revealField) {
      const firstField = Object.keys(next).find(
        (fieldId) => fieldId !== "_form",
      );
      const errorStep = firstField
        ? definition.steps.findIndex((item) =>
            item.fieldIds.includes(firstField),
          )
        : -1;
      if (errorStep >= 0) setStepIndex(errorStep);
    }
    setErrors(next);
    window.setTimeout(() => summaryRef.current?.focus(), 0);
  }

  function setAnswer(fieldId: string, value: ConversionAnswers[string]) {
    setAnswers((current) => ({ ...current, [fieldId]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[fieldId];
      delete next._form;
      return next;
    });
  }

  function validateStep() {
    const next: Errors = {};
    for (const field of fields) {
      const value = answers[field.id];
      if (
        field.required &&
        (value === undefined ||
          value === "" ||
          value === false ||
          (Array.isArray(value) && value.length === 0))
      )
        next[field.id] = "This field is required.";
    }
    if (Object.keys(next).length) reportErrors(next);
    else setErrors({});
    return Object.keys(next).length === 0;
  }

  async function submit() {
    if (!validateStep() || !sessionId) return;
    setSubmitting(true);
    try {
      const response = await fetch("/api/conversions/v1/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, answers }),
      });
      const body = (await response.json()) as { errors?: Errors };
      if (!response.ok) {
        reportErrors(
          body.errors ?? { _form: "Submission failed. Please try again." },
          true,
        );
        return;
      }
      setComplete(true);
      const message = completionMessage(schemaId, sessionId, surface);
      window.dispatchEvent(
        new CustomEvent("cael:conversion-complete", { detail: message }),
      );
      if (window.parent !== window) window.parent.postMessage(message, "*");
      if (definition.successAction.type === "redirect")
        window.location.assign(definition.successAction.url);
    } catch {
      reportErrors({
        _form: "Submission failed. Check your connection and try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function uploadFile(field: ConversionField, file: File) {
    if (!sessionId) return;
    setUploadingField(field.id);
    setErrors((current) => {
      const next = { ...current };
      delete next[field.id];
      return next;
    });
    const data = new FormData();
    data.set("sessionId", sessionId);
    data.set("fieldId", field.id);
    data.set("file", file);
    try {
      const response = await fetch("/api/conversions/v1/uploads", {
        method: "POST",
        body: data,
      });
      if (!response.ok) throw new Error("upload_failed");
      setAnswer(field.id, (await response.json()) as ConversionAnswers[string]);
    } catch {
      setErrors((current) => ({
        ...current,
        [field.id]: "This file could not be uploaded. Check its type and size.",
      }));
    } finally {
      setUploadingField(null);
    }
  }

  if (complete && definition.successAction.type !== "redirect") {
    return (
      <div className={styles.shell} style={conversionThemeStyle(theme)}>
        <section
          className={styles.card}
          aria-labelledby="conversion-success-title"
        >
          <div className={styles.success} role="status">
            <div className={styles.successMark} aria-hidden="true">
              ✓
            </div>
            <h1 className={styles.title} id="conversion-success-title">
              Complete
            </h1>
            <p className={styles.successText}>
              {definition.successAction.message}
            </p>
          </div>
        </section>
      </div>
    );
  }

  const errorEntries = Object.entries(errors);
  return (
    <div className={styles.shell} style={conversionThemeStyle(theme)}>
      <section className={styles.card} aria-labelledby="conversion-title">
        <header className={styles.header}>
          <p className={styles.eyebrow}>
            {surface === "chat" ? "In conversation" : "Secure form"}
          </p>
          <h1 className={styles.title} id="conversion-title">
            {definition.title}
          </h1>
          <p className={styles.progress}>
            Step {stepIndex + 1} of {definition.steps.length}
          </p>
        </header>
        <form
          className={styles.body}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (stepIndex < definition.steps.length - 1) {
              if (validateStep()) {
                setErrors({});
                setStepIndex((value) => value + 1);
              }
            } else void submit();
          }}
        >
          {errorEntries.length > 0 ? (
            <div
              className={styles.errorSummary}
              role="alert"
              tabIndex={-1}
              ref={summaryRef}
            >
              <strong>There is a problem</strong>
              <ul>
                {errorEntries.map(([fieldId, message]) => (
                  <li key={fieldId}>
                    {fieldId === "_form" ? (
                      message
                    ) : (
                      <a href={`#conversion-${fieldId}`}>{message}</a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <h2 className={styles.stepTitle}>{step.title}</h2>
          <div className={styles.fields}>
            {fields.map((field) => {
              const error = errors[field.id];
              const describedBy = error
                ? `conversion-${field.id}-error`
                : undefined;
              if (field.type === "consent") {
                return (
                  <div className={styles.field} key={field.id}>
                    <label
                      className={styles.option}
                      htmlFor={`conversion-${field.id}`}
                    >
                      <input
                        id={`conversion-${field.id}`}
                        type="checkbox"
                        checked={answers[field.id] === true}
                        aria-describedby={describedBy}
                        aria-invalid={Boolean(error)}
                        onChange={(event) =>
                          setAnswer(field.id, event.target.checked)
                        }
                      />
                      <span>
                        {field.consent?.text ?? field.label}
                        {field.required ? (
                          <span className={styles.required}> *</span>
                        ) : null}
                      </span>
                    </label>
                    {error ? (
                      <p className={styles.error} id={describedBy}>
                        {error}
                      </p>
                    ) : null}
                  </div>
                );
              }
              if (field.type === "multi") {
                const selected = Array.isArray(answers[field.id])
                  ? (answers[field.id] as string[])
                  : [];
                return (
                  <fieldset
                    className={styles.optionGroup}
                    key={field.id}
                    aria-describedby={describedBy}
                  >
                    <legend className={styles.legend}>
                      {field.label}
                      {field.required ? (
                        <span className={styles.required}> *</span>
                      ) : null}
                    </legend>
                    <div className={styles.options}>
                      {field.options?.map((option) => (
                        <label className={styles.option} key={option.value}>
                          <input
                            type="checkbox"
                            checked={selected.includes(option.value)}
                            onChange={(event) =>
                              setAnswer(
                                field.id,
                                event.target.checked
                                  ? [...selected, option.value]
                                  : selected.filter(
                                      (value) => value !== option.value,
                                    ),
                              )
                            }
                          />
                          <span>{option.label}</span>
                        </label>
                      ))}
                    </div>
                    {error ? (
                      <p className={styles.error} id={describedBy}>
                        {error}
                      </p>
                    ) : null}
                  </fieldset>
                );
              }
              const common = {
                id: `conversion-${field.id}`,
                name: field.id,
                "aria-describedby": describedBy,
                "aria-invalid": Boolean(error),
              };
              return (
                <div className={styles.field} key={field.id}>
                  <label className={styles.label} htmlFor={common.id}>
                    {field.label}
                    {field.required ? (
                      <span className={styles.required}> *</span>
                    ) : null}
                  </label>
                  {field.type === "textarea" ? (
                    <textarea
                      {...common}
                      className={`${styles.textarea} ${error ? styles.invalid : ""}`}
                      value={String(answers[field.id] ?? "")}
                      placeholder={field.placeholder}
                      onChange={(event) =>
                        setAnswer(field.id, event.target.value)
                      }
                    />
                  ) : field.type === "select" ? (
                    <select
                      {...common}
                      className={`${styles.select} ${error ? styles.invalid : ""}`}
                      value={String(answers[field.id] ?? "")}
                      onChange={(event) =>
                        setAnswer(field.id, event.target.value)
                      }
                    >
                      <option value="">Choose an option</option>
                      {field.options?.map((option) => (
                        <option value={option.value} key={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  ) : field.type === "file" ? (
                    <input
                      {...common}
                      className={`${styles.control} ${error ? styles.invalid : ""}`}
                      type="file"
                      accept={field.validations?.allowedMimeTypes?.join(",")}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void uploadFile(field, file);
                      }}
                    />
                  ) : (
                    <input
                      {...common}
                      className={`${styles.control} ${error ? styles.invalid : ""}`}
                      type={inputType(field)}
                      inputMode={
                        field.type === "phone"
                          ? "tel"
                          : field.type === "number"
                            ? "decimal"
                            : undefined
                      }
                      autoComplete={
                        field.type === "email"
                          ? "email"
                          : field.type === "phone"
                            ? "tel"
                            : field.id.includes("name")
                              ? "name"
                              : undefined
                      }
                      value={String(answers[field.id] ?? "")}
                      placeholder={field.placeholder}
                      min={field.validations?.min}
                      max={field.validations?.max}
                      minLength={field.validations?.minLength}
                      maxLength={field.validations?.maxLength}
                      onChange={(event) =>
                        setAnswer(field.id, normalizeValue(field, event.target))
                      }
                    />
                  )}
                  {error ? (
                    <p className={styles.error} id={describedBy}>
                      {error}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className={styles.actions}>
            {stepIndex > 0 ? (
              <button
                className={styles.button}
                type="button"
                onClick={() => {
                  setErrors({});
                  setStepIndex((value) => value - 1);
                }}
              >
                Back
              </button>
            ) : (
              <span />
            )}
            <button
              className={`${styles.button} ${styles.primary}`}
              type="submit"
              disabled={
                opening || submitting || Boolean(uploadingField) || !sessionId
              }
            >
              {opening
                ? "Opening…"
                : uploadingField
                  ? "Uploading…"
                  : submitting
                    ? "Submitting…"
                    : stepIndex === definition.steps.length - 1
                      ? "Submit"
                      : "Continue"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
