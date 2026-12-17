"use client";

import { Package } from "lucide-react";
import { useActionState } from "react";

import { applyTemplatePack, type SetupFormState } from "../actions";

const initial: SetupFormState = { error: null };

/**
 * Optional start: a sector pack fills the agent's settings, queues a starting
 * text for approval and publishes the pack's lead form and instant result.
 */
export function PackPicker({
  siteId,
  packs,
  applied,
}: {
  siteId: string;
  packs: { key: string; label: string; summary: string }[];
  applied: string | null;
}) {
  const [state, action, pending] = useActionState(applyTemplatePack, initial);
  if (!packs.length) return null;
  return (
    <section
      aria-labelledby="pack-title"
      className="border-line mb-8 rounded-[1.25rem] border p-5"
    >
      <h2 id="pack-title" className="flex items-center gap-2 font-semibold">
        <Package aria-hidden="true" className="size-4" />
        Hazır paketle başla{" "}
        <span className="text-body text-sm font-normal">(isteğe bağlı)</span>
      </h2>
      <p className="text-body mt-1 text-sm">
        Sektörünüze uygun bir paket; temsilci ayarlarını, müşteri formunu ve
        anlık sonucu hazırlar. Paket bilgisi Eğitim sayfasında sizin onayınızı
        bekler.
      </p>
      <form action={action} className="mt-4 grid gap-2 sm:grid-cols-2">
        <input type="hidden" name="siteId" value={siteId} />
        {packs.map((pack) => (
          <button
            key={pack.key}
            type="submit"
            name="pack"
            value={pack.key}
            disabled={pending}
            aria-pressed={applied === pack.key}
            className="border-line hover:border-edge focus-ring aria-pressed:border-ink rounded-xl border p-4 text-left text-sm disabled:opacity-60"
          >
            <span className="block font-semibold">
              {pack.label}
              {applied === pack.key ? " · uygulandı" : ""}
            </span>
            <span className="text-body mt-1 block">{pack.summary}</span>
          </button>
        ))}
      </form>
      {pending ? (
        <p role="status" className="text-body mt-3 text-sm">
          Paket uygulanıyor…
        </p>
      ) : null}
      {state.error ? (
        <p role="alert" className="text-rose-ink mt-3 text-sm font-semibold">
          {state.error}
        </p>
      ) : null}
    </section>
  );
}
