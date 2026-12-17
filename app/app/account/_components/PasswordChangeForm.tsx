"use client";

import { Eye, EyeOff } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";

import { updateAccountPassword, type PasswordFormState } from "../actions";

const initialState: PasswordFormState = { error: null, saved: false };

function PasswordField({
  id,
  name,
  label,
  autoComplete,
  minLength,
}: {
  id: string;
  name: string;
  label: string;
  autoComplete: "current-password" | "new-password";
  minLength?: number;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      <div className="relative mt-1.5 max-w-md">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          required
          minLength={minLength}
          className="border-line bg-paper focus-ring w-full rounded-xl border py-2.5 pr-12 pl-3.5 text-sm"
        />
        <button
          type="button"
          aria-controls={id}
          aria-pressed={visible}
          aria-label={`${label} göster`}
          onClick={() => setVisible((prev) => !prev)}
          className="text-body hover:text-ink absolute inset-y-0 right-1 my-auto inline-flex size-9 items-center justify-center rounded-lg transition-colors"
        >
          {visible ? (
            <EyeOff className="size-4" aria-hidden="true" />
          ) : (
            <Eye className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}

export function PasswordChangeForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(
    updateAccountPassword,
    initialState,
  );

  useEffect(() => {
    if (state.saved) {
      formRef.current?.reset();
    }
  }, [state.saved]);

  return (
    <section
      aria-labelledby="password-change-title"
      className="border-line rounded-[1.25rem] border p-5"
    >
      <h3 id="password-change-title" className="text-base font-semibold">
        Şifre yenileme
      </h3>
      <p className="text-body mt-1 text-sm">
        Hesabınızın güvenliği için en az 8 karakterli yeni bir şifre belirleyin.
      </p>

      <form ref={formRef} action={action} className="mt-5 space-y-4">
        <PasswordField
          id="account-current-password"
          name="currentPassword"
          label="Mevcut şifre"
          autoComplete="current-password"
        />
        <PasswordField
          id="account-new-password"
          name="newPassword"
          label="Yeni şifre"
          autoComplete="new-password"
          minLength={8}
        />
        <PasswordField
          id="account-confirm-password"
          name="confirmPassword"
          label="Yeni şifre tekrar"
          autoComplete="new-password"
          minLength={8}
        />

        <div className="border-line flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <div className="text-sm">
            {state.error ? (
              <p role="alert" className="text-rose-ink font-medium">
                {state.error}
              </p>
            ) : state.saved ? (
              <p role="status" className="text-cael-ink font-medium">
                Şifreniz güncellendi.
              </p>
            ) : (
              <p className="text-body text-xs">
                Şifre güncellendikten sonra mevcut oturumunuz açık kalır.
              </p>
            )}
          </div>
          <button
            type="submit"
            disabled={pending}
            className="bg-ink focus-ring inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-60"
          >
            {pending ? "Güncelleniyor..." : "Şifreyi güncelle"}
          </button>
        </div>
      </form>
    </section>
  );
}
