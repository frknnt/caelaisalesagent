"use client";

import { useState } from "react";

import type { InstantResult } from "@/lib/instant-results/types";

import styles from "./InstantResultView.module.css";

export function InstantResultView({
  result,
  shared = false,
}:
  | { result: InstantResult; shared?: false }
  | { result: Omit<InstantResult, "sessionId">; shared: true }) {
  const sessionId = "sessionId" in result ? result.sessionId : "";
  const [shareUrl, setShareUrl] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function createShare() {
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch(
        `/api/conversions/v1/results/${result.id}/share`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId }),
        },
      );
      if (!response.ok) throw new Error("share_failed");
      const body = (await response.json()) as { url: string };
      setShareUrl(body.url);
      await navigator.clipboard?.writeText(body.url).catch(() => {});
      setStatus("A private seven-day link is ready and copied when permitted.");
    } catch {
      setStatus("The private link could not be created. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function prepareEmail() {
    if (!consent) {
      setStatus("Confirm that you requested this result email.");
      return;
    }
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch(
        `/api/conversions/v1/results/${result.id}/email`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            recipient: email,
            consent,
          }),
        },
      );
      const body = (await response.json()) as { mailto?: string };
      if (!response.ok || !body.mailto) throw new Error("email_failed");
      setStatus("Your email app is opening. You remain in control of sending.");
      window.location.assign(body.mailto);
    } catch {
      setStatus(
        "The email draft could not be prepared. Check the address and consent.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <article
      className={styles.card}
      aria-labelledby={`result-title-${result.id}`}
    >
      <header className={styles.header}>
        <p className={styles.eyebrow}>Instant result · {result.templateName}</p>
        <h1 className={styles.title} id={`result-title-${result.id}`}>
          {result.title}
        </h1>
        <p className={styles.narrative}>{result.narrative}</p>
      </header>
      <div className={styles.body}>
        {result.sections.map((section) => (
          <section className={styles.section} key={section.id}>
            <h2>{section.title}</h2>
            <p>{section.body}</p>
            <ul>
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
        <section
          className={styles.meta}
          aria-label="Result evidence and assumptions"
        >
          <div>
            <h2>Assumptions</h2>
            <ul>
              {result.assumptions.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h2>Sources</h2>
            <ul>
              {result.sources.map((source) => (
                <li key={`${source.kind}-${source.label}`}>
                  {source.label} ({source.kind})
                </li>
              ))}
            </ul>
          </div>
        </section>
        <p className={styles.disclaimer}>{result.disclaimer}</p>
        {!shared ? (
          <section className={styles.actions} aria-label="Result actions">
            <a
              className={styles.button}
              href={`/api/conversions/v1/results/${result.id}/download?session=${encodeURIComponent(sessionId)}`}
            >
              Download
            </a>
            <button
              className={styles.button}
              type="button"
              disabled={busy}
              onClick={() => void createShare()}
            >
              Share privately
            </button>
            {shareUrl ? <a href={shareUrl}>Open private link</a> : null}
            <div className={styles.email}>
              <label htmlFor={`result-email-${result.id}`}>Email address</label>
              <input
                className={styles.input}
                id={`result-email-${result.id}`}
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
              <label className={styles.consent}>
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(event) => setConsent(event.target.checked)}
                />
                <span>
                  I requested this transactional result email. This does not
                  grant marketing consent.
                </span>
              </label>
              <button
                className={styles.button}
                type="button"
                disabled={busy || !email}
                onClick={() => void prepareEmail()}
              >
                Prepare email
              </button>
            </div>
            {status ? (
              <p
                className={`${styles.status} ${status.includes("could not") ? styles.error : ""}`}
                role="status"
              >
                {status}
              </p>
            ) : null}
          </section>
        ) : null}
      </div>
    </article>
  );
}
