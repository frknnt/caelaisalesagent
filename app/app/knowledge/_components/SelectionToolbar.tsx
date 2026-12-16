"use client";

import { useEffect, useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";

export function SelectionToolbar({ formId }: { formId: string }) {
  const [selected, setSelected] = useState(0);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    const selector = `input[type="checkbox"][name="sourceId"][form="${formId}"]`;
    const boxes = () => [
      ...document.querySelectorAll<HTMLInputElement>(selector),
    ];
    const refresh = () => {
      const current = boxes();
      setTotal(current.length);
      setSelected(current.filter((item) => item.checked).length);
    };
    refresh();
    document.addEventListener("change", refresh);
    return () => document.removeEventListener("change", refresh);
  }, [formId]);

  const toggleAll = (checked: boolean) => {
    const selector = `input[type="checkbox"][name="sourceId"][form="${formId}"]`;
    document.querySelectorAll<HTMLInputElement>(selector).forEach((item) => {
      item.checked = checked;
    });
    setSelected(checked ? total : 0);
  };

  return (
    <div className="flex flex-1 flex-wrap items-center gap-3">
      <label className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          checked={total > 0 && selected === total}
          onChange={(event) => toggleAll(event.target.checked)}
          className="accent-ink size-4"
        />
        Tümünü seç
      </label>
      <span className="text-body text-sm" aria-live="polite">
        {selected
          ? `${selected} kaynak seçildi`
          : "Toplu işlem için kaynak seçin"}
      </span>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <button
          type="submit"
          name="intent"
          value="reindex"
          disabled={!selected}
          className="focus-ring border-line inline-flex min-h-10 items-center gap-2 rounded-full border bg-paper px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-45"
        >
          <RefreshCw aria-hidden="true" className="size-4" />
          Yeniden eğit
        </button>
        <label className="inline-flex min-h-10 items-center gap-2 text-xs text-body">
          <input
            type="checkbox"
            name="confirmDelete"
            className="accent-rose-ink size-4"
          />
          Silmeyi onayla
        </label>
        <button
          type="submit"
          name="intent"
          value="delete"
          disabled={!selected}
          className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-full border border-rose-ink bg-paper px-4 text-sm font-semibold text-rose-ink disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Trash2 aria-hidden="true" className="size-4" />
          Sil
        </button>
      </div>
    </div>
  );
}
