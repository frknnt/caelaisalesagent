"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { cn } from "@/lib/cn";

import {
  setConversationPriority,
  type ConversationPriorityLevel,
} from "../actions";
import {
  normalizePriority,
  PRIORITY_OPTIONS,
  PriorityBars,
} from "./priority";

export function ConversationPriority({
  conversationId,
  initialPriority,
}: {
  conversationId: string;
  initialPriority: string | null | undefined;
}) {
  const router = useRouter();
  const [priority, setPriority] = useState<ConversationPriorityLevel>(
    normalizePriority(initialPriority),
  );
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const current =
    PRIORITY_OPTIONS.find((item) => item.value === priority) ??
    PRIORITY_OPTIONS[2]!;

  const handleSelect = (next: ConversationPriorityLevel) => {
    if (next === priority) {
      setOpen(false);
      return;
    }
    const previous = priority;
    setError(null);
    setPriority(next);
    setOpen(false);
    startTransition(async () => {
      const result = await setConversationPriority(conversationId, next);
      if (!result.ok) {
        setPriority(previous);
        setError(result.error ?? "Öncelik güncellenemedi.");
        return;
      }
      router.refresh();
    });
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={isPending}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Öncelik: ${current.label}`}
        className={cn(
          "focus-ring inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors",
          current.tone === "rose"
            ? "bg-mist text-rose-ink hover:bg-rose-soft"
            : current.tone === "ink"
              ? "bg-mist text-ink hover:bg-edge/40"
              : "border-line bg-paper text-body hover:border-edge hover:text-ink border font-medium",
        )}
      >
        <PriorityBars activeBars={current.activeBars} tone={current.tone} />
        <span>{current.label}</span>
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label="Konuşma önceliği seçin"
          className="border-line bg-paper shadow-float absolute top-[calc(100%+0.4rem)] left-0 z-30 w-80 rounded-2xl border p-1.5"
        >
          {PRIORITY_OPTIONS.map((option) => {
            const selected = option.value === priority;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => handleSelect(option.value)}
                className={cn(
                  "focus-ring flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-xs transition-colors",
                  selected ? "bg-mist" : "hover:bg-mist/60",
                )}
              >
                <span className="grid flex-1 grid-cols-[7.25rem_minmax(0,1fr)] items-center gap-2.5">
                  <span
                    className={cn(
                      "inline-flex items-center gap-2 whitespace-nowrap",
                      option.tone === "rose"
                        ? "text-rose-ink font-semibold"
                        : option.tone === "ink"
                          ? "text-ink font-semibold"
                          : "text-body font-medium",
                    )}
                  >
                    <PriorityBars
                      activeBars={option.activeBars}
                      tone={option.tone}
                    />
                    <span>{option.label}</span>
                  </span>
                  <span className="text-body leading-snug">
                    {option.description}
                  </span>
                </span>
                {selected ? (
                  <Check
                    aria-hidden="true"
                    className="text-ink size-4 shrink-0"
                  />
                ) : (
                  <span aria-hidden="true" className="size-4 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-rose-ink mt-1 text-[0.6875rem]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
