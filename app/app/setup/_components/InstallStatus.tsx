"use client";

import { CircleCheck, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";

const CHECK_EVERY_MS = 10_000;

/**
 * Install state of the widget. "Kuruldu" comes from the server once the
 * widget first loads on the site; until then the page checks again on its
 * own every few seconds (and on demand).
 */
export function InstallStatus({
  installedAt,
  hostname,
}: {
  installedAt: string | null;
  hostname: string | null;
}) {
  const router = useRouter();
  const [checking, startChecking] = useTransition();

  useEffect(() => {
    if (installedAt) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible")
        startChecking(() => router.refresh());
    }, CHECK_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [installedAt, router]);

  if (installedAt)
    return (
      <p
        role="status"
        className="bg-mint-soft text-mint-ink flex items-start gap-2 rounded-2xl p-4 text-sm font-semibold"
      >
        <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        Kuruldu: temsilciniz {hostname ?? "sitenizde"}
        {hostname ? " üzerinde" : ""} yüklendi.
      </p>
    );
  return (
    <div
      role="status"
      className="bg-amber-soft flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 text-sm"
    >
      <p className="flex items-start gap-2">
        <LoaderCircle
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 motion-safe:animate-spin"
        />
        <span>
          <span className="font-semibold">Kurulum bekleniyor.</span> Kodu
          sitenize ekleyip sayfayı bir kez açın; bu sayfa kendini kontrol eder.
        </span>
      </p>
      <button
        type="button"
        onClick={() => startChecking(() => router.refresh())}
        disabled={checking}
        className="focus-ring border-line bg-paper inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold disabled:opacity-60"
      >
        {checking ? "Kontrol ediliyor…" : "Şimdi kontrol et"}
      </button>
    </div>
  );
}
