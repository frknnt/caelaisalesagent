import { X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";
import {
  setupStepLabels,
  setupSteps,
  type SetupStep,
} from "@/lib/workspace/assistant-setup";

/**
 * The wizard sheet: title, Bilgi · Kişilik · Görünüm · Yayın bar, body and a
 * footer for the step's buttons. Closing returns to the overview; whatever
 * was saved stays saved.
 */
export function WizardFrame({
  step,
  progress,
  title,
  subtitle,
  children,
  footer,
}: {
  step: SetupStep;
  /** 0–1 within the whole wizard; a step may advance it part way. */
  progress: number;
  title: string;
  subtitle?: string | undefined;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const current = setupSteps.indexOf(step);
  return (
    <div className="mx-auto w-full max-w-[90rem] px-3 py-4 sm:px-6 sm:py-8">
      <section
        aria-labelledby="wizard-title"
        className="bg-paper border-line overflow-hidden rounded-[1.5rem] border shadow-[0_24px_60px_-40px_rgba(0,0,0,0.45)]"
      >
        <header className="border-line flex items-start justify-between gap-4 border-b px-5 py-4 sm:px-8 sm:py-5">
          <div className="min-w-0">
            <h1
              id="wizard-title"
              className="font-display text-xl leading-tight font-semibold tracking-tight sm:text-[1.625rem]"
            >
              {title}
            </h1>
            {subtitle ? (
              <p className="text-body mt-1 text-sm sm:text-base">{subtitle}</p>
            ) : null}
          </div>
          <Link
            href="/app"
            aria-label="Sihirbazı kapat"
            className="focus-ring hover:bg-mist grid size-10 shrink-0 place-items-center rounded-full"
          >
            <X aria-hidden="true" className="size-5" />
          </Link>
        </header>

        <nav aria-label="Kurulum adımları" className="px-5 pt-4 sm:px-8">
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold">
            {setupSteps.map((key, index) => (
              <li key={key} className="flex items-center gap-2">
                {index > 0 ? (
                  <span aria-hidden="true" className="text-body/60">
                    ·
                  </span>
                ) : null}
                <span
                  aria-current={index === current ? "step" : undefined}
                  className={cn(
                    index === current
                      ? "text-ink underline decoration-2 underline-offset-[6px]"
                      : "text-body font-medium",
                  )}
                >
                  {setupStepLabels[key]}
                  {index < current ? (
                    <span className="sr-only"> (tamamlandı)</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
          <div
            role="progressbar"
            aria-label="Kurulum ilerlemesi"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
            className="bg-mist mt-2 h-1.5 overflow-hidden rounded-full"
          >
            <span
              className="bg-ink block h-full rounded-full transition-[width]"
              style={{ width: `${Math.max(4, progress * 100)}%` }}
            />
          </div>
        </nav>

        <div className="px-5 py-6 sm:px-8 sm:py-8">{children}</div>

        {footer ? (
          <footer className="border-line flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4 sm:px-8">
            {footer}
          </footer>
        ) : null}
      </section>
    </div>
  );
}

export const backButtonClass =
  "border-line hover:border-edge focus-ring inline-flex min-h-12 items-center gap-2 rounded-full border px-5 text-sm font-semibold";
export const primaryButtonClass =
  "bg-ink focus-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white hover:bg-black disabled:cursor-not-allowed disabled:bg-black/35";
