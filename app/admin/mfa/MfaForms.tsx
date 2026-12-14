"use client";

import { useActionState, useState, useTransition } from "react";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { Button } from "@/components/ui/Button";

import {
  startAdminMfaEnrollment,
  verifyAdminMfa,
  type EnrollState,
  type MfaState,
} from "./actions";

const field =
  "focus-ring min-h-12 w-full max-w-[12rem] rounded-xl border border-edge bg-paper px-3 text-center font-mono text-lg tracking-[0.3em] text-ink";

export function CodeForm({
  factorId,
  next,
}: {
  factorId: string;
  next: string;
}) {
  const [state, action] = useActionState<MfaState, FormData>(verifyAdminMfa, {
    error: null,
  });
  return (
    <form action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="factorId" value={factorId} />
      <input type="hidden" name="next" value={next} />
      <div>
        <label
          htmlFor="mfa-code"
          className="mb-1.5 block text-sm font-medium text-ink"
        >
          Doğrulama kodu
        </label>
        <input
          id="mfa-code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          autoFocus
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "mfa-error" : undefined}
          className={field}
        />
        {state.error ? (
          <p id="mfa-error" role="alert" className="mt-2 text-sm text-rose-ink">
            {state.error}
          </p>
        ) : null}
      </div>
      <div>
        <SubmitButton label="Doğrula" pendingLabel="Doğrulanıyor…" />
      </div>
    </form>
  );
}

export function EnrollForm({ next }: { next: string }) {
  const [enrollment, setEnrollment] = useState<EnrollState>({
    status: "idle",
    error: null,
  });
  const [pending, startTransition] = useTransition();
  if (enrollment.status === "enrolled") {
    return (
      <div className="grid gap-5">
        <ol className="grid gap-1 text-sm text-body">
          <li>1. Doğrulayıcı uygulamanızla kare kodu okutun.</li>
          <li>2. Uygulamanın gösterdiği 6 haneli kodu girin.</li>
        </ol>
        {/* Supabase returns the QR code as an SVG data URL. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={enrollment.qrCode}
          alt="Doğrulayıcı uygulaması için kare kod"
          width={176}
          height={176}
          className="rounded-xl border border-line bg-white p-2"
        />
        <p className="text-sm text-body">
          Kare kodu okutamıyorsanız bu anahtarı elle girin:{" "}
          <code className="rounded bg-fog px-1.5 py-0.5 font-mono text-ink break-all">
            {enrollment.secret}
          </code>
        </p>
        <CodeForm factorId={enrollment.factorId} next={next} />
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      {enrollment.error ? (
        <p role="alert" className="text-sm text-rose-ink">
          {enrollment.error}
        </p>
      ) : null}
      <div>
        <Button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () =>
              setEnrollment(await startAdminMfaEnrollment()),
            )
          }
        >
          {pending ? "Hazırlanıyor…" : "Doğrulayıcıyı kur"}
        </Button>
      </div>
    </div>
  );
}
