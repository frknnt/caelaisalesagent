"use client";

import { X } from "lucide-react";
import { useCallback, useEffect, useId, useRef } from "react";

import { LineChooser } from "./LineChooser";

/**
 * First-visit "Asistanınız ne için?" question. A native modal dialog: focus
 * moves inside and stays there, Escape or the close button postpones the
 * choice (the overview keeps a reminder), and focus returns to the page.
 */
export function LinePickerDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const close = useCallback(() => ref.current?.close(), []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className="bg-paper text-ink m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] max-w-[70rem] overflow-y-auto overscroll-contain rounded-[1.75rem] p-0 shadow-2xl backdrop:bg-black/40"
    >
      <div className="border-line flex items-start justify-between gap-4 border-b px-5 py-4 sm:px-7 sm:py-5">
        <div>
          <h2
            id={titleId}
            className="font-display text-xl font-semibold tracking-tight sm:text-2xl"
          >
            Asistanınız ne için?
          </h2>
          <p id={descriptionId} className="text-body mt-1 text-sm">
            İşinize uyan hattı seçin. Önerilen adımlar ve entegrasyonlar buna
            göre düzenlenir; sonra Hesap › İşletme türü sayfasından
            değiştirebilirsiniz.
          </p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Sonra seçerim"
          className="focus-ring hover:bg-mist -mr-2 grid size-11 shrink-0 place-items-center rounded-full transition-colors"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>
      <div className="px-4 py-5 sm:px-7 sm:py-6">
        <LineChooser next="/app/plans" onSaved={close} />
      </div>
    </dialog>
  );
}
