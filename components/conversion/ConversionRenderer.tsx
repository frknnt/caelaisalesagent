"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { InstantResultView } from "@/components/instant-results/InstantResultView";
import type { InstantResult } from "@/lib/instant-results/types";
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
import {
  criticalFieldIds,
  isPrefillable,
  prefillOf,
  sameValue,
  type FieldStateMap,
  type FieldValue,
} from "@/lib/conversion-state/fields";

import styles from "./ConversionRenderer.module.css";

type Props = {
  schemaId: string;
  versionId: string;
  definition: ConversionSchemaDefinition;
  surface: ConversionSurface;
  theme: ConversionTheme;
  resultTemplateKey?: string;
};

type Errors = Record<string, string>;
type FieldStatePayload = { fields: FieldStateMap; critical: string[] };

const AUTOSAVE_MS = 500;

function isEmpty(value: unknown) {
  return (
    value === undefined ||
    value === "" ||
    value === false ||
    (Array.isArray(value) && value.length === 0)
  );
}

function displayValue(field: ConversionField, value: unknown) {
  if (isEmpty(value)) return "Not provided";
  if (field.type === "consent") return "Accepted";
  if (field.type === "file")
    return (value as { name?: string }).name ?? "Uploaded file";
  if (field.type === "select" || field.type === "multi") {
    const values = Array.isArray(value) ? value : [value];
    return values
      .map(
        (item) =>
          field.options?.find((option) => option.value === item)?.label ??
          String(item),
      )
      .join(", ");
  }
  return String(value);
}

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
  resultTemplateKey,
}: Props) {
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<ConversionAnswers>({});
  const [errors, setErrors] = useState<Errors>({});
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [opening, setOpening] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);
  const [instantResult, setInstantResult] = useState<InstantResult | null>(
    null,
  );
  const [resultError, setResultError] = useState("");
  const [fieldStates, setFieldStates] = useState<FieldStateMap>({});
  const [offers, setOffers] = useState<Record<string, FieldValue>>({});
  const [confirming, setConfirming] = useState<string | null>(null);
  const fieldStatesRef = useRef<FieldStateMap>({});
  const touched = useRef(new Set<string>());
  const saveTimers = useRef(new Map<string, number>());
  const summaryRef = useRef<HTMLDivElement>(null);
  const critical = useMemo(() => criticalFieldIds(definition), [definition]);
  const reviewing = stepIndex >= definition.steps.length;
  const step =
    definition.steps[Math.min(stepIndex, definition.steps.length - 1)]!;
  const fieldsById = useMemo(
    () => new Map(definition.fields.map((field) => [field.id, field])),
    [definition.fields],
  );
  const fields = step.fieldIds
    .map((id) => fieldsById.get(id))
    .filter((field): field is ConversionField => Boolean(field))
    .filter((field) => isFieldVisible(field, answers));

  const storeState = useCallback((payload: FieldStatePayload) => {
    fieldStatesRef.current = payload.fields;
    setFieldStates(payload.fields);
  }, []);

  /** Puts reliable known values into untouched inputs; offers the rest. */
  const applyKnownValues = useCallback(
    (payload: FieldStatePayload) => {
      storeState(payload);
      const fill: Record<string, FieldValue> = {};
      const offer: Record<string, FieldValue> = {};
      for (const [fieldId, state] of Object.entries(payload.fields)) {
        const field = fieldsById.get(fieldId);
        if (!field || !isPrefillable(field) || touched.current.has(fieldId))
          continue;
        const prefill = prefillOf(state);
        if (prefill.kind === "fill") fill[fieldId] = prefill.value;
        else if (prefill.kind === "offer") offer[fieldId] = prefill.value;
      }
      setAnswers((current) => ({ ...current, ...fill }));
      setOffers((current) => {
        const next = { ...current, ...offer };
        for (const fieldId of Object.keys(fill)) delete next[fieldId];
        return next;
      });
    },
    [fieldsById, storeState],
  );

  const postField = useCallback(
    async (body: {
      fieldId: string;
      action: "set" | "reject" | "confirm";
      value?: unknown;
    }) => {
      if (!sessionId) return "The form is not ready yet.";
      const response = await fetch("/api/conversions/v1/fields", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, ...body }),
      });
      const payload = (await response.json().catch(() => ({}))) as
        FieldStatePayload | { error?: string };
      if (!response.ok) {
        const error = (payload as { error?: string }).error;
        // Field validation messages end with a period; codes do not.
        return error && error.endsWith(".")
          ? error
          : "This value could not be saved. Edit it and try again.";
      }
      storeState(payload as FieldStatePayload);
      return null;
    },
    [sessionId, storeState],
  );

  // Chat card: the widget frame prefills from the conversation it holds.
  useEffect(() => {
    if (!sessionId || surface !== "chat" || window.parent === window) return;
    const onMessage = (event: MessageEvent) => {
      if (
        event.source !== window.parent ||
        event.origin !== window.location.origin
      )
        return;
      const data = event.data as {
        cael?: number;
        type?: string;
        sessionId?: string;
        state?: FieldStatePayload;
      } | null;
      if (
        data?.cael === 1 &&
        data.type === "conversion-prefill" &&
        data.sessionId === sessionId &&
        data.state &&
        typeof data.state.fields === "object"
      )
        applyKnownValues(data.state);
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage(
      { cael: 1, type: "conversion-session", sessionId },
      window.location.origin,
    );
    return () => window.removeEventListener("message", onMessage);
  }, [applyKnownValues, sessionId, surface]);

  // Form -> chat: the card shows how many details are already known.
  useEffect(() => {
    if (surface !== "chat" || window.parent === window) return;
    const prefillable = definition.fields.filter(
      (field) => isPrefillable(field) && isFieldVisible(field, answers),
    );
    window.parent.postMessage(
      {
        cael: 1,
        type: "conversion-progress",
        known: prefillable.filter((field) => !isEmpty(answers[field.id]))
          .length,
        total: prefillable.length,
      },
      window.location.origin,
    );
  }, [answers, definition.fields, surface]);

  useEffect(() => {
    const timers = saveTimers.current;
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);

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
      const needsConfirmation =
        firstField && next[firstField]?.startsWith("Please review");
      if (errorStep >= 0 && !needsConfirmation) setStepIndex(errorStep);
      if (needsConfirmation) setStepIndex(definition.steps.length);
    }
    setErrors(next);
    window.setTimeout(() => summaryRef.current?.focus(), 0);
  }

  function scheduleSave(fieldId: string, value: ConversionAnswers[string]) {
    const field = fieldsById.get(fieldId);
    if (!field || !isPrefillable(field) || !sessionId) return;
    window.clearTimeout(saveTimers.current.get(fieldId));
    saveTimers.current.set(
      fieldId,
      window.setTimeout(() => {
        saveTimers.current.delete(fieldId);
        const stored = fieldStatesRef.current[fieldId];
        if (isEmpty(value)) {
          if (stored && stored.status !== "rejected")
            void postField({ fieldId, action: "reject" }).catch(() => {});
        } else if (
          !stored ||
          !sameValue(stored.value, value) ||
          stored.status === "suggested" ||
          stored.status === "rejected"
        )
          void postField({ fieldId, action: "set", value }).catch(() => {});
      }, AUTOSAVE_MS),
    );
  }

  function setAnswer(fieldId: string, value: ConversionAnswers[string]) {
    touched.current.add(fieldId);
    setOffers((current) => {
      if (!(fieldId in current)) return current;
      const next = { ...current };
      delete next[fieldId];
      return next;
    });
    scheduleSave(fieldId, value);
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

  const reviewFields = definition.fields.filter(
    (field) =>
      isFieldVisible(field, answers) &&
      definition.steps.some((item) => item.fieldIds.includes(field.id)),
  );
  const fromConversation = (fieldId: string) => {
    const state = fieldStates[fieldId];
    return Boolean(
      state &&
      state.source !== "visitor_form" &&
      state.status !== "rejected" &&
      sameValue(state.value, answers[fieldId]),
    );
  };
  const isConfirmed = (fieldId: string) => {
    const state = fieldStates[fieldId];
    return (
      state?.status === "confirmed" && sameValue(state.value, answers[fieldId])
    );
  };
  const unconfirmed = reviewFields.filter(
    (field) =>
      critical.includes(field.id) &&
      !isEmpty(answers[field.id]) &&
      !isConfirmed(field.id),
  );

  async function confirmField(field: ConversionField) {
    const value = answers[field.id];
    window.clearTimeout(saveTimers.current.get(field.id));
    saveTimers.current.delete(field.id);
    setConfirming(field.id);
    try {
      const failure =
        (await postField({ fieldId: field.id, action: "set", value })) ??
        (await postField({ fieldId: field.id, action: "confirm", value }));
      if (failure) {
        reportErrors({ [field.id]: failure });
        return;
      }
      setErrors((current) => {
        const next = { ...current };
        delete next[field.id];
        delete next._form;
        return next;
      });
    } catch {
      reportErrors({
        [field.id]: "This value could not be confirmed. Edit it and try again.",
      });
    } finally {
      setConfirming(null);
    }
  }

  function editField(fieldId: string) {
    const target = definition.steps.findIndex((item) =>
      item.fieldIds.includes(fieldId),
    );
    if (target < 0) return;
    setErrors({});
    setStepIndex(target);
    window.setTimeout(
      () => document.getElementById(`conversion-${fieldId}`)?.focus(),
      0,
    );
  }

  async function submit() {
    if (!sessionId) return;
    if (unconfirmed.length) {
      reportErrors(
        Object.fromEntries(
          unconfirmed.map((field) => [
            field.id,
            `Confirm ${field.label} before submitting.`,
          ]),
        ),
      );
      return;
    }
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
      if (resultTemplateKey) {
        const resultResponse = await fetch("/api/conversions/v1/results", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            templateKey: resultTemplateKey,
          }),
        });
        const resultBody = (await resultResponse.json()) as {
          result?: InstantResult;
          message?: string;
        };
        if (resultResponse.ok && resultBody.result) {
          setInstantResult(resultBody.result);
        } else {
          setResultError(
            resultBody.message ??
              "Your form was submitted, but the instant result is unavailable.",
          );
        }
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
    if (instantResult) return <InstantResultView result={instantResult} />;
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
            {resultError ? (
              <p className={styles.error} role="alert">
                {resultError}
              </p>
            ) : null}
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
            {reviewing
              ? "Review your details"
              : `Step ${stepIndex + 1} of ${definition.steps.length}`}
          </p>
        </header>
        <form
          className={styles.body}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!reviewing) {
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
                      <a
                        href={`${reviewing ? "#conversion-review-" : "#conversion-"}${fieldId}`}
                      >
                        {message}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {reviewing ? (
            <div className={styles.review}>
              <h2 className={styles.stepTitle}>Check before you send</h2>
              <p className={styles.hint}>
                Values marked “Confirm” are used to contact you. Please check
                each one.
              </p>
              <dl className={styles.reviewList}>
                {reviewFields.map((field) => {
                  const needs =
                    critical.includes(field.id) && !isEmpty(answers[field.id]);
                  const confirmed = isConfirmed(field.id);
                  const error = errors[field.id];
                  return (
                    <div className={styles.reviewRow} key={field.id}>
                      <dt>{field.label}</dt>
                      <dd>
                        <span className={styles.reviewValue}>
                          {displayValue(field, answers[field.id])}
                        </span>
                        <span className={styles.reviewActions}>
                          {needs ? (
                            confirmed ? (
                              <span className={styles.confirmed}>
                                Confirmed
                              </span>
                            ) : (
                              <button
                                type="button"
                                className={`${styles.button} ${styles.primary} ${styles.small}`}
                                id={`conversion-review-${field.id}`}
                                disabled={confirming !== null}
                                aria-describedby={
                                  error
                                    ? `conversion-${field.id}-error`
                                    : undefined
                                }
                                aria-label={`Confirm ${field.label}`}
                                onClick={() => void confirmField(field)}
                              >
                                {confirming === field.id
                                  ? "Confirming…"
                                  : `Confirm`}
                              </button>
                            )
                          ) : null}
                          <button
                            type="button"
                            className={`${styles.button} ${styles.small}`}
                            aria-label={`Edit ${field.label}`}
                            onClick={() => editField(field.id)}
                          >
                            Edit
                          </button>
                        </span>
                        {error ? (
                          <p
                            className={styles.error}
                            id={`conversion-${field.id}-error`}
                          >
                            {error}
                          </p>
                        ) : null}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          ) : null}
          {reviewing ? null : (
            <h2 className={styles.stepTitle}>{step.title}</h2>
          )}
          <div className={styles.fields} hidden={reviewing}>
            {(reviewing ? [] : fields).map((field) => {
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
                  {fromConversation(field.id) ? (
                    <p className={styles.source}>
                      From your chat
                      {fieldStates[field.id]?.status === "suggested"
                        ? " · please check"
                        : ""}
                    </p>
                  ) : null}
                  {field.id in offers ? (
                    <div
                      className={styles.offer}
                      role="group"
                      aria-label={`Suggestion for ${field.label}`}
                    >
                      <span>
                        From your chat, not certain:{" "}
                        <strong>{displayValue(field, offers[field.id])}</strong>
                      </span>
                      <button
                        type="button"
                        className={`${styles.button} ${styles.small}`}
                        onClick={() => setAnswer(field.id, offers[field.id]!)}
                      >
                        Use this
                      </button>
                      <button
                        type="button"
                        className={`${styles.button} ${styles.small}`}
                        onClick={() => {
                          setOffers((current) => {
                            const next = { ...current };
                            delete next[field.id];
                            return next;
                          });
                          touched.current.add(field.id);
                          void postField({
                            fieldId: field.id,
                            action: "reject",
                          }).catch(() => {});
                        }}
                      >
                        Dismiss
                      </button>
                    </div>
                  ) : null}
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
                opening ||
                submitting ||
                Boolean(uploadingField) ||
                !sessionId ||
                (reviewing && unconfirmed.length > 0)
              }
            >
              {opening
                ? "Opening…"
                : uploadingField
                  ? "Uploading…"
                  : submitting
                    ? "Submitting…"
                    : reviewing
                      ? "Submit"
                      : stepIndex === definition.steps.length - 1
                        ? "Review"
                        : "Continue"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
