"use client";

import { ArrowLeft, Check } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";

import { cn } from "@/lib/cn";
import {
  accentPresets,
  isAccent,
  type WidgetPosition,
} from "@/lib/workspace/assistant-setup";

import { saveLook, type SetupFormState } from "../actions";
import { WidgetPreview, contrastText } from "./WidgetPreview";
import {
  WizardFrame,
  backButtonClass,
  primaryButtonClass,
} from "./WizardFrame";

const initial: SetupFormState = { error: null };

export function LookStep({
  siteId,
  name,
  welcome,
  starters,
  initialAccent,
  initialPosition,
}: {
  siteId: string;
  name: string;
  welcome: string;
  starters: string[];
  initialAccent: string;
  initialPosition: WidgetPosition;
}) {
  const [accent, setAccent] = useState(initialAccent);
  const [position, setPosition] = useState(initialPosition);
  const [state, action, pending] = useActionState(saveLook, initial);

  return (
    <WizardFrame
      step="look"
      progress={0.64}
      title="Görünümü ayarlayın"
      subtitle="Widget rengini ve sayfadaki yerini seçin."
      footer={
        <>
          <Link
            href={`/app/setup?site=${siteId}&step=personality`}
            className={backButtonClass}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Geri
          </Link>
          <button
            type="submit"
            form="look-form"
            disabled={pending}
            className={primaryButtonClass}
          >
            {pending ? "Kaydediliyor…" : "İyi görünüyor, deneyelim"}
          </button>
        </>
      }
    >
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <form id="look-form" action={action} aria-busy={pending}>
          <input type="hidden" name="siteId" value={siteId} />
          <input type="hidden" name="accent" value={accent} />
          <fieldset>
            <legend className="text-sm font-semibold">Ana renk</legend>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {accentPresets.map((color) => (
                <label
                  key={color}
                  className="focus-within:ring-ink relative grid size-12 cursor-pointer place-items-center rounded-full focus-within:ring-2 focus-within:ring-offset-2"
                  style={{ background: color }}
                >
                  <input
                    type="radio"
                    name="accentPreset"
                    value={color}
                    checked={accent === color}
                    onChange={() => setAccent(color)}
                    aria-label={`Renk ${color}`}
                    className="sr-only"
                  />
                  {accent === color ? (
                    <Check
                      aria-hidden="true"
                      className="size-5"
                      style={{ color: contrastText(color) }}
                    />
                  ) : null}
                </label>
              ))}
              <label className="border-line flex min-h-12 items-center gap-2 rounded-full border px-4 text-sm font-semibold">
                Özel
                <input
                  type="color"
                  value={accent}
                  onChange={(event) =>
                    isAccent(event.target.value.toLowerCase()) &&
                    setAccent(event.target.value.toLowerCase())
                  }
                  aria-label="Özel renk seç"
                  className="size-7 cursor-pointer rounded-full border-0 bg-transparent p-0"
                />
              </label>
            </div>
          </fieldset>

          <fieldset className="mt-8">
            <legend className="text-sm font-semibold">Konum</legend>
            <div className="mt-3 grid max-w-md grid-cols-2 gap-3">
              {(
                [
                  ["bottom-left", "Sol alt"],
                  ["bottom-right", "Sağ alt"],
                ] as const
              ).map(([value, label]) => (
                <label
                  key={value}
                  className={cn(
                    "focus-within:ring-ink flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border px-4 text-sm font-semibold focus-within:ring-2",
                    position === value ? "border-ink" : "border-line",
                  )}
                >
                  <input
                    type="radio"
                    name="position"
                    value={value}
                    checked={position === value}
                    onChange={() => setPosition(value)}
                    className="accent-ink size-4"
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          {state.error ? (
            <p
              role="alert"
              className="text-rose-ink mt-5 text-sm font-semibold"
            >
              {state.error}
            </p>
          ) : null}
        </form>

        <div
          className={cn(
            "flex",
            position === "bottom-left"
              ? "justify-start"
              : "justify-center xl:justify-end",
          )}
        >
          <WidgetPreview
            name={name}
            welcome={welcome}
            starters={starters}
            accent={accent}
          />
        </div>
      </div>
    </WizardFrame>
  );
}
