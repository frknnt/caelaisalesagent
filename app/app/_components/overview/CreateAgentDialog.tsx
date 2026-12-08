"use client";

import { ArrowRight, Plus, SlidersHorizontal, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useId, useRef } from "react";

/**
 * "Yeni temsilci oluştur": the quick wizard (recommended) or the full manual
 * checklist. A native modal dialog: focus stays inside, Escape closes it.
 */
export function CreateAgentDialog({ label }: { label: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        className="bg-ink focus-ring mt-9 inline-flex min-h-13 items-center gap-2 rounded-full px-7 text-[0.9375rem] font-semibold text-white transition hover:bg-black"
      >
        <Plus aria-hidden="true" className="size-4" />
        {label}
      </button>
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
                <span className="bg-cael-soft text-cael-ink rounded-full px-2.5 py-0.5 text-xs font-semibold">
                  Önerilen
                </span>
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

          <p
            aria-hidden="true"
            className="text-body flex items-center gap-3 text-xs font-semibold"
          >
            <span className="bg-line h-px flex-1" />
            veya
            <span className="bg-line h-px flex-1" />
          </p>

          <section
            aria-labelledby={`${titleId}-manual`}
            className="bg-mist flex flex-col gap-5 rounded-[1.25rem] p-5 sm:flex-row sm:items-center sm:p-6"
          >
            <span
              aria-hidden="true"
              className="bg-paper border-line grid size-14 shrink-0 place-items-center rounded-2xl border"
            >
              <SlidersHorizontal className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <h3
                id={`${titleId}-manual`}
                className="text-lg font-semibold tracking-tight"
              >
                Manuel kurulum
              </h3>
              <p className="text-body mt-1 text-sm">
                Site, bilgi, form, yönlendirme ve yayın adımlarını tek tek
                kendiniz yapılandırın.
              </p>
            </div>
            <Link
              href="/app/onboarding"
              className="border-line bg-paper hover:border-edge focus-ring inline-flex min-h-12 shrink-0 items-center justify-center rounded-full border px-6 text-sm font-semibold"
            >
              Manuel kurulumu aç
            </Link>
          </section>
        </div>
      </dialog>
    </>
  );
}
