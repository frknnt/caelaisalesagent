"use client";

import {
  ArrowRight,
  BedDouble,
  Check,
  CircleDashed,
  Globe,
  Store,
  type LucideIcon,
} from "lucide-react";
import { useActionState, useEffect, useState } from "react";

import { cn } from "@/lib/cn";
import {
  assistantLines,
  freePlanNote,
  lineDefinitions,
  type AssistantLine,
} from "@/lib/workspace/assistant-line";

import { chooseAssistantLine, type ChooseLineState } from "../business/actions";

const icons: Record<AssistantLine, LucideIcon> = {
  universal: Globe,
  ecommerce: Store,
  hospitality: BedDouble,
};

const chooseLabels: Record<AssistantLine, string> = {
  universal: "Genel'i seç",
  ecommerce: "E-ticareti seç",
  hospitality: "Konaklamayı seç",
};

const initial: ChooseLineState = { status: "idle", message: "" };

export function LineChooser({
  current,
  onSaved,
  next,
}: {
  current?: AssistantLine | undefined;
  onSaved?: (line: AssistantLine) => void;
  /** Where to go after saving; the action accepts only /app/plans. */
  next?: "/app/plans";
}) {
  const [state, formAction, pending] = useActionState(
    chooseAssistantLine,
    initial,
  );
  const [pressed, setPressed] = useState<AssistantLine | null>(null);

  useEffect(() => {
    if (state.status === "saved" && state.line) onSaved?.(state.line);
  }, [state, onSaved]);

  const selected =
    state.status === "saved" && state.line ? state.line : current;

  return (
    <form action={formAction} aria-busy={pending}>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {assistantLines.map((key) => {
          const line = lineDefinitions[key];
          const Icon = icons[key];
          const isSelected = selected === key;
          return (
            <li
              key={key}
              className={cn(
                "bg-paper flex flex-col rounded-[1.5rem] border p-5 transition-colors sm:p-6",
                isSelected ? "border-ink" : "border-line",
              )}
            >
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="bg-mist grid size-11 shrink-0 place-items-center rounded-2xl"
                >
                  <Icon className="size-5" />
                </span>
                <h3 className="font-display text-xl font-semibold tracking-tight">
                  {line.label}
                </h3>
                {isSelected ? (
                  <span className="bg-cael-soft text-cael-ink ml-auto rounded-full px-2.5 py-0.5 text-xs font-semibold">
                    Seçili
                  </span>
                ) : null}
              </div>
              <p className="mt-4 text-sm font-semibold">{line.audience}</p>
              <ul className="mt-3 flex-1 space-y-2.5">
                {line.capabilities.map((capability) => (
                  <li
                    key={capability.label}
                    className="text-body flex gap-2.5 text-sm"
                  >
                    {capability.status === "available" ? (
                      <Check
                        aria-hidden="true"
                        className="text-cael-ink mt-0.5 size-4 shrink-0"
                      />
                    ) : (
                      <CircleDashed
                        aria-hidden="true"
                        className="mt-0.5 size-4 shrink-0 opacity-60"
                      />
                    )}
                    <span>
                      {capability.label}
                      {capability.status === "planned" ? (
                        <span className="bg-mist text-body ml-1.5 inline-block rounded-full px-2 py-px text-[0.6875rem] font-semibold whitespace-nowrap">
                          Planlanan
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
              <button
                type="submit"
                name="line"
                value={key}
                disabled={pending || isSelected}
                onClick={() => setPressed(key)}
                className={cn(
                  "focus-ring mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition",
                  isSelected
                    ? "border-line text-body border"
                    : "bg-ink text-white hover:bg-black disabled:opacity-60",
                )}
              >
                {pending && pressed === key
                  ? "Kaydediliyor…"
                  : isSelected
                    ? "Şu anki seçim"
                    : chooseLabels[key]}
                {!isSelected && !(pending && pressed === key) ? (
                  <ArrowRight aria-hidden="true" className="size-4" />
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
      {state.status === "error" ? (
        <p
          role="alert"
          className="bg-rose-soft text-rose-ink mt-4 rounded-2xl px-4 py-3 text-center text-sm"
        >
          {state.message}
        </p>
      ) : (
        <p role="status" className="sr-only">
          {state.message}
        </p>
      )}
      {freePlanNote ? (
        <p className="text-body mt-4 text-center text-sm">{freePlanNote}</p>
      ) : null}
    </form>
  );
}
