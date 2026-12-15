"use client";

import { Eye, EyeOff } from "lucide-react";
import { useRef, useState, type RefObject } from "react";

import { inputClass } from "@/components/forms/Field";
import { cn } from "@/lib/cn";

export const passwordMismatchMessage = "Şifreler aynı değil.";

/** One password with a show/hide toggle. Sign-in asks for it once. */
export function PasswordInput({
  id,
  name,
  label,
  toggleLabel,
  autoComplete = "current-password",
  minLength,
  inputRef,
  onInput,
}: {
  id: string;
  name: string;
  label: string;
  /** Toggle name; its pressed state says whether the text shows. */
  toggleLabel: string;
  autoComplete?: "current-password" | "new-password";
  minLength?: number | undefined;
  inputRef?: RefObject<HTMLInputElement | null>;
  onInput?: () => void;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <div className="relative mt-2">
        <input
          ref={inputRef}
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          required
          minLength={minLength}
          onInput={onInput}
          className={cn(inputClass, "min-h-13 pr-14")}
        />
        <button
          type="button"
          aria-controls={id}
          aria-pressed={visible}
          aria-label={`${toggleLabel} göster`}
          onClick={() => setVisible((value) => !value)}
          className="text-body hover:text-ink absolute inset-y-0 right-1 my-auto inline-flex size-11 items-center justify-center rounded-xl transition-colors"
        >
          {visible ? (
            <EyeOff className="size-5" aria-hidden="true" />
          ) : (
            <Eye className="size-5" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}

/**
 * A new password and its repeat, each with a show/hide toggle. The browser
 * blocks the form until both match; the server action checks the same again.
 * Only for setting a password: signing in asks for it once.
 */
export function PasswordFields({
  minLength,
}: {
  minLength?: number | undefined;
}) {
  const first = useRef<HTMLInputElement>(null);
  const second = useRef<HTMLInputElement>(null);

  const check = () => {
    const repeat = second.current;
    if (!repeat) return;
    repeat.setCustomValidity(
      repeat.value && repeat.value !== first.current?.value
        ? passwordMismatchMessage
        : "",
    );
  };

  return (
    <>
      <PasswordInput
        id="password"
        name="password"
        label="Yeni şifre"
        toggleLabel="Yeni şifreyi"
        autoComplete="new-password"
        minLength={minLength}
        inputRef={first}
        onInput={check}
      />
      <PasswordInput
        id="password-confirm"
        name="password_confirm"
        label="Yeni şifre tekrar"
        toggleLabel="Yeni şifre tekrarını"
        autoComplete="new-password"
        minLength={minLength}
        inputRef={second}
        onInput={check}
      />
    </>
  );
}
