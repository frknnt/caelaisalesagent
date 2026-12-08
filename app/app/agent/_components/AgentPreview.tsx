"use client";

import { useActionState } from "react";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { previewAgentDraft, type PreviewState } from "../actions";

const initial: PreviewState = { result: null, error: null };

export function AgentPreview({ versionId }: { versionId: string }) {
  const [state, action] = useActionState(previewAgentDraft, initial);
  return (
    <section
      className="border-line border bg-paper p-5"
      aria-labelledby="preview-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="preview-title" className="text-xl font-medium">
            Yalıtılmış önizleme
          </h2>
          <p className="mt-1 text-sm text-body">
            Yalnızca simülasyondur. Müşteri, olay, konuşma, metrik veya araç yan
            etkisi oluşturmaz.
          </p>
        </div>
        <span className="rounded-full bg-mint-soft px-3 py-1 text-xs font-semibold text-mint-ink">
          Yalıtılmış
        </span>
      </div>
      <form action={action} className="mt-5 grid gap-3">
        <input type="hidden" name="versionId" value={versionId} />
        <label className="grid gap-1 text-sm font-medium">
          Test mesajı
          <textarea
            className="focus-ring border-edge min-h-28 border bg-paper px-3 py-2"
            name="message"
            maxLength={1000}
            required
            placeholder="Kapsamı, tonu veya yasak bir konuyu sorun"
          />
        </label>
        <SubmitButton
          label="Yalıtılmış önizlemeyi çalıştır"
          pendingLabel="Simüle ediliyor…"
        />
      </form>
      {state.error ? (
        <p role="alert" className="mt-4 bg-rose-soft p-3 text-sm text-rose-ink">
          {state.error}
        </p>
      ) : null}
      {state.result ? (
        <div
          className="mt-4 border border-violet bg-violet-soft p-4"
          role="status"
          aria-live="polite"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-ink">
            Taslak v{state.result.versionNumber} · simüle edilmiş yanıt
          </p>
          <p className="mt-2 whitespace-pre-wrap">{state.result.reply}</p>
          <p className="mt-2 text-xs text-body">
            İnsan devri: {state.result.handoff ? "evet" : "hayır"}
          </p>
        </div>
      ) : null}
    </section>
  );
}
