"use client";

import { Check, Copy, ShieldCheck, ShieldOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  disableMfaFactor,
  startMfaEnrollment,
  verifyMfaEnrollment,
} from "../actions";

export type VerifiedMfaFactor = {
  id: string;
  friendlyName: string;
  createdAt: string | null;
};

type PendingEnrollment = {
  factorId: string;
  qrCode: string;
  secret: string;
};

const dateFormatter = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
});

export function MfaSettingsPanel({
  factors,
}: {
  factors: VerifiedMfaFactor[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [enrollment, setEnrollment] = useState<PendingEnrollment | null>(null);
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isEnabled = factors.length > 0;

  const handleStart = () => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await startMfaEnrollment();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setEnrollment({
        factorId: result.factorId,
        qrCode: result.qrCode,
        secret: result.secret,
      });
      setCode("");
    });
  };

  const handleCancel = () => {
    const active = enrollment;
    setEnrollment(null);
    setCode("");
    setError(null);
    if (active) {
      startTransition(async () => {
        await disableMfaFactor(active.factorId);
      });
    }
  };

  const handleVerify = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!enrollment) return;
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await verifyMfaEnrollment(enrollment.factorId, code);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setEnrollment(null);
      setCode("");
      setNotice("İki adımlı doğrulama etkinleştirildi.");
      router.refresh();
    });
  };

  const handleDisable = (factorId: string) => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await disableMfaFactor(factorId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setNotice("İki adımlı doğrulama devre dışı bırakıldı.");
      router.refresh();
    });
  };

  const handleCopy = async () => {
    if (!enrollment) return;
    try {
      await navigator.clipboard.writeText(enrollment.secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="border-line rounded-[1.25rem] border p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className={
                isEnabled
                  ? "bg-cael-soft text-cael-ink grid size-10 shrink-0 place-items-center rounded-full"
                  : "bg-mist text-body grid size-10 shrink-0 place-items-center rounded-full"
              }
            >
              {isEnabled ? (
                <ShieldCheck className="size-5" />
              ) : (
                <ShieldOff className="size-5" />
              )}
            </span>
            <div>
              <p className="text-sm font-semibold">
                Doğrulama uygulaması (TOTP)
              </p>
              <p className="text-body mt-0.5 text-xs">
                Google Authenticator, 1Password veya Authy gibi bir uygulama ile
                6 haneli tek kullanımlık kod üretir.
              </p>
            </div>
          </div>
          <span
            className={
              isEnabled
                ? "bg-cael-soft text-cael-ink rounded-full px-3 py-1 text-xs font-semibold"
                : "bg-mist text-body rounded-full px-3 py-1 text-xs font-semibold"
            }
          >
            {isEnabled ? "Etkin" : "Etkin değil"}
          </span>
        </div>

        {isEnabled ? (
          <ul className="divide-line mt-4 divide-y border-t border-line pt-2">
            {factors.map((factor) => (
              <li
                key={factor.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
              >
                <div>
                  <p className="font-semibold">{factor.friendlyName}</p>
                  {factor.createdAt ? (
                    <p className="text-body text-xs">
                      Eklendi:{" "}
                      {dateFormatter.format(new Date(factor.createdAt))}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleDisable(factor.id)}
                  className="border-line hover:border-edge focus-ring inline-flex min-h-10 items-center rounded-full border px-4 text-xs font-semibold transition-colors disabled:opacity-60"
                >
                  Devre dışı bırak
                </button>
              </li>
            ))}
          </ul>
        ) : !enrollment ? (
          <div className="mt-4 border-t border-line pt-4">
            <button
              type="button"
              disabled={isPending}
              onClick={handleStart}
              className="bg-ink focus-ring inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-60"
            >
              {isPending
                ? "Hazırlanıyor..."
                : "İki adımlı doğrulamayı etkinleştir"}
            </button>
          </div>
        ) : null}
      </div>

      {enrollment ? (
        <form
          onSubmit={handleVerify}
          className="border-line bg-mist/40 space-y-5 rounded-[1.25rem] border p-5"
        >
          <div>
            <h3 className="text-base font-semibold">
              1. QR kodu doğrulama uygulamanızla tarayın
            </h3>
            <p className="text-body mt-1 text-sm">
              Uygulama üzerinden QR kodu okutun veya aşağıdaki kurulum
              anahtarını elle girin.
            </p>
          </div>

          <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
            <div className="border-line bg-paper rounded-2xl border p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={enrollment.qrCode}
                alt="İki adımlı doğrulama QR kodu"
                width={176}
                height={176}
                className="size-44"
              />
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-body text-xs font-semibold uppercase">
                Kurulum anahtarı
              </p>
              <div className="border-line bg-paper flex items-center gap-2 rounded-xl border px-3 py-2">
                <code className="min-w-0 flex-1 truncate font-mono text-xs">
                  {enrollment.secret}
                </code>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="hover:bg-mist focus-ring inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold"
                >
                  {copied ? (
                    <>
                      <Check aria-hidden="true" className="size-3.5" />
                      Kopyalandı
                    </>
                  ) : (
                    <>
                      <Copy aria-hidden="true" className="size-3.5" />
                      Kopyala
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="mfa-verify-code"
              className="block text-sm font-semibold"
            >
              2. Uygulamadaki 6 haneli kodu girin
            </label>
            <input
              id="mfa-verify-code"
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              placeholder="000000"
              value={code}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              className="border-line bg-paper focus-ring mt-1.5 w-full max-w-[12rem] rounded-xl border px-3.5 py-2.5 font-mono text-base tracking-[0.25em]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={isPending || code.length !== 6}
              className="bg-ink focus-ring inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-60"
            >
              {isPending ? "Doğrulanıyor..." : "Doğrula ve etkinleştir"}
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={handleCancel}
              className="border-line bg-paper hover:border-edge focus-ring inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-semibold"
            >
              İptal
            </button>
          </div>
        </form>
      ) : null}

      {error ? (
        <p role="alert" className="text-rose-ink text-sm font-medium">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-cael-ink text-sm font-medium">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
