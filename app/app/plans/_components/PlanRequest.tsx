"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import { cn } from "@/lib/cn";

import {
  requestPlanAction,
  withdrawPlanRequestAction,
  type PlanRequestResult,
} from "../actions";

function RequestButton({
  dark,
  label,
  describedBy,
}: {
  dark: boolean;
  label: string;
  describedBy: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-describedby={describedBy}
      className={cn(
        "focus-ring inline-flex min-h-12 w-full items-center justify-center rounded-full px-5 text-sm font-semibold transition disabled:opacity-60",
        dark
          ? "text-ink bg-white hover:bg-white/90"
          : "bg-ink text-white hover:bg-black",
      )}
    >
      {pending ? "Gönderiliyor…" : label}
    </button>
  );
}

/**
 * A plan card's call to action in the panel: owners and admins send a plan
 * request; Cael staff assign the plan once they approve it.
 */
export function PlanRequestButton({
  planId,
  requested,
  canRequest,
  dark,
}: {
  planId: string;
  /** This plan is the open request. */
  requested: boolean;
  canRequest: boolean;
  dark: boolean;
}) {
  const [state, action] = useActionState<PlanRequestResult, FormData>(
    requestPlanAction,
    null,
  );
  if (requested)
    return (
      <p
        className={cn(
          "inline-flex min-h-12 w-full items-center justify-center rounded-full border px-5 text-sm font-semibold",
          dark ? "border-white/20 text-white" : "border-line text-body",
        )}
      >
        Talep edildi · Cael inceliyor
      </p>
    );
  if (!canRequest)
    return (
      <p className={cn("text-sm", dark ? "text-white/65" : "text-body")}>
        Plan talebini hesap sahibi veya yönetici gönderebilir.
      </p>
    );
  return (
    <form action={action}>
      <input type="hidden" name="planId" value={planId} />
      <RequestButton
        dark={dark}
        label="Bu planı talep et"
        describedBy={`plan-${planId}`}
      />
      {state ? (
        <p
          role={state.ok ? "status" : "alert"}
          className={cn(
            "mt-2 text-sm",
            state.ok
              ? dark
                ? "text-white/80"
                : "text-body"
              : dark
                ? "text-rose-200"
                : "text-rose-ink",
          )}
        >
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

/** Takes back the open request. */
export function WithdrawPlanRequest() {
  const [state, action] = useActionState<PlanRequestResult, FormData>(
    withdrawPlanRequestAction,
    null,
  );
  return (
    <form action={action} className="shrink-0">
      <WithdrawButton />
      {state && !state.ok ? (
        <p role="alert" className="text-rose-ink mt-2 text-sm">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

function WithdrawButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="focus-ring border-line hover:border-edge bg-paper inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold disabled:opacity-60"
    >
      {pending ? "Geri alınıyor…" : "Talebi geri al"}
    </button>
  );
}
