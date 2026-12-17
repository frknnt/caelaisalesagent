"use client";

import { ArrowRight, Plus, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useId, useRef } from "react";

/**
 * "Yeni temsilci oluştur": the quick wizard (recommended) or the full manual
 * checklist. A native modal dialog: focus stays inside, Escape closes it.
 * `tile` renders the trigger as an empty slot in the assistant grid.
 */
export function CreateAgentDialog({
  label,
  variant = "hero",
  detail,
}: {
  label: string;
  variant?: "hero" | "tile";
  detail?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  return (
    <>
      {variant === "tile" ? (
        <button
          type="button"
          onClick={() => ref.current?.showModal()}
          className="border-line hover:border-edge hover:bg-mist focus-ring flex min-h-[15rem] w-full flex-col items-center justify-center gap-3 rounded-[1.25rem] border-2 border-dashed px-5 py-8 text-center transition-colors"
        >
          <span
            aria-hidden="true"
            className="bg-ink grid size-12 place-items-center rounded-full text-white"
          >
            <Plus className="size-5" />
          </span>
          <span className="font-semibold">{label}</span>
          {detail ? (
            <span className="text-body max-w-[16rem] text-sm">{detail}</span>
          ) : null}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => ref.current?.showModal()}
          className="bg-ink focus-ring mt-9 inline-flex min-h-13 items-center gap-2 rounded-full px-7 text-[0.9375rem] font-semibold text-white transition hover:bg-black"
        >
          <Plus aria-hidden="true" className="size-4" />
          {label}
        </button>
      )}
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        className="bg-paper text-ink m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] max-w-[52rem] overflow-y-auto overscroll-contain rounded-[1.5rem] p-0 text-left shadow-2xl backdrop:bg-black/40"
      >
        <div className="border-line flex items-center justify-between gap-4 border-b px-5 py-4 sm:px-7">
          <h2
            id={titleId}
            className="text-[1.0625rem] font-semibold tracking-tight"
          >
            Yeni temsilci oluştur
          </h2>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label="Kapat"
            className="focus-ring hover:bg-mist grid size-10 place-items-center rounded-full"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <div className="space-y-4 p-5 sm:p-7">
          <section
            aria-labelledby={`${titleId}-wizard`}
            className="border-ink flex flex-col gap-5 rounded-[1.25rem] border-2 p-5 sm:flex-row sm:items-center sm:p-6"
          >
            <span
              aria-hidden="true"
              className="bg-ink grid size-14 shrink-0 place-items-center rounded-2xl text-white"
            >
              <Sparkles className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  id={`${titleId}-wizard`}
                  className="text-lg font-semibold tracking-tight"
                >
                  Hızlı kurulum sihirbazı
                </h3>
              </div>
              <p className="text-body mt-1 text-sm">
                Dört adımda bilgi kaynağını, kişiliği ve görünümü ayarlayın;
                sonunda sitenize eklenecek kodu alın. Her ayarı sonra
                değiştirebilirsiniz.
              </p>
            </div>
            <Link
              href="/app/setup"
              className="bg-ink focus-ring inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white hover:bg-black"
            >
              Sihirbazla oluştur
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </section>
        </div>
      </dialog>
    </>
  );
}
