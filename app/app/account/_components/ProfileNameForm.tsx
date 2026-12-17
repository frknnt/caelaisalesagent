"use client";

import { useActionState } from "react";

import { updateProfileName, type ProfileFormState } from "../actions";

const initialState: ProfileFormState = { error: null, saved: false };

export function ProfileNameForm({
  defaultName,
  email,
}: {
  defaultName: string;
  email: string | null;
}) {
  const [state, action, pending] = useActionState(
    updateProfileName,
    initialState,
  );

  return (
    <form action={action} className="space-y-5">
      <div>
        <label
          htmlFor="account-display-name"
          className="block text-sm font-semibold"
        >
          Görünen ad
        </label>
        <input
          id="account-display-name"
          name="displayName"
          type="text"
          required
          minLength={2}
          maxLength={80}
          defaultValue={defaultName}
          className="border-line bg-paper focus-ring mt-1.5 w-full max-w-md rounded-xl border px-3.5 py-2.5 text-sm"
        />
        <p className="text-body mt-1.5 text-xs">
          Canlı sohbetlerde ve ekip listesinde bu ad görünür.
        </p>
      </div>

      {email ? (
        <div>
          <p className="text-sm font-semibold">E-posta</p>
          <p className="border-line bg-mist text-body mt-1.5 max-w-md rounded-xl border px-3.5 py-2.5 text-sm">
            {email}
          </p>
        </div>
      ) : null}

      <div className="border-line flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <div className="text-sm">
          {state.error ? (
            <p role="alert" className="text-rose-ink font-medium">
              {state.error}
            </p>
          ) : state.saved ? (
            <p role="status" className="text-cael-ink font-medium">
              Değişiklikler kaydedildi.
            </p>
          ) : (
            <p className="text-body">Tüm değişiklikler güncel</p>
          )}
        </div>
        <button
          type="submit"
          disabled={pending}
          className="bg-ink focus-ring inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-60"
        >
          {pending ? "Kaydediliyor..." : "Değişiklikleri kaydet"}
        </button>
      </div>
    </form>
  );
}
