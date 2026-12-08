"use client";

import {
  createContext,
  startTransition,
  useActionState,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";

import type { PrivacyActionState } from "../actions";

type Action = (
  state: PrivacyActionState,
  formData: FormData,
) => Promise<PrivacyActionState>;

const initial: PrivacyActionState = { status: "idle", message: "" };

const PendingContext = createContext(false);

export function PendingButton({
  label,
  pendingLabel,
  tone = "primary",
}: {
  label: string;
  pendingLabel: string;
  tone?: "primary" | "quiet" | "danger";
}) {
  const pending = useContext(PendingContext);
  const tones = {
    primary: "bg-black text-white",
    quiet: "border-line border bg-paper",
    danger: "bg-red-700 text-white",
  };
  return (
    <button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className={`focus-ring min-h-11 rounded-full px-5 text-sm font-medium disabled:opacity-60 ${tones[tone]}`}
    >
      {pending ? pendingLabel : label}
    </button>
  );
}

export function ActionForm({
  action,
  label,
  className = "",
  children,
}: {
  action: Action;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, initial);
  const form = useRef<HTMLFormElement>(null);
  // Keep what was typed when an action is refused; clear it after success.
  useEffect(() => {
    if (state.status === "success") form.current?.reset();
  }, [state]);
  const link =
    state.link && typeof window !== "undefined"
      ? new URL(state.link, window.location.origin).toString()
      : state.link;
  return (
    <form
      ref={form}
      aria-label={label}
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      <PendingContext.Provider value={pending}>
        {children}
      </PendingContext.Provider>
      <div aria-live="polite" className="sm:col-span-full">
        {state.status === "error" ? (
          <p role="alert" className="text-sm font-medium text-red-700">
            {state.message}
          </p>
        ) : null}
        {state.status === "success" ? (
          <p role="status" className="text-sm font-medium text-mint-ink">
            {state.message}
          </p>
        ) : null}
        {link ? (
          <label className="mt-2 grid gap-1 text-sm font-medium">
            Tek kullanımlık indirme bağlantısı
            <input
              readOnly
              value={link}
              className="focus-ring border-edge min-h-11 border bg-paper px-3 font-mono text-xs"
              onFocus={(event) => event.currentTarget.select()}
            />
          </label>
        ) : null}
      </div>
    </form>
  );
}
