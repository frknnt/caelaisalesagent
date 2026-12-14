"use client";

import { useActionState, type ReactNode } from "react";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { cn } from "@/lib/cn";

export type ActionResult = { ok: boolean; message: string } | null;
export type PlatformAction = (
  state: ActionResult,
  formData: FormData,
) => Promise<ActionResult>;

/**
 * A platform write form. The server action answers with one message; it is
 * announced politely on success and as an alert on failure.
 */
export function ActionForm({
  action,
  children,
  submitLabel,
  pendingLabel,
  className,
  label,
}: {
  action: PlatformAction;
  children: ReactNode;
  submitLabel: string;
  pendingLabel: string;
  className?: string;
  label: string;
}) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form
      action={formAction}
      aria-label={label}
      className={cn("grid gap-4", className)}
    >
      {children}
      <div className="flex flex-wrap items-center gap-4">
        <SubmitButton
          label={submitLabel}
          pendingLabel={pendingLabel}
          className="sm:min-w-0"
        />
        <p
          role={state && !state.ok ? "alert" : "status"}
          className={cn(
            "text-sm",
            state?.ok ? "text-mint-ink" : "text-rose-ink",
          )}
        >
          {state?.message ?? ""}
        </p>
      </div>
    </form>
  );
}
