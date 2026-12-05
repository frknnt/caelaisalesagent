"use client";

import { useState, useSyncExternalStore } from "react";

type State = "missing" | "ready" | "loading" | "done" | "invalid" | "failed";

const MESSAGES: Record<Exclude<State, "ready" | "loading">, string> = {
  missing: "Bu bağlantı eksik. Size gönderilen bağlantının tamamını açın.",
  done: "Dosyanız indirildi. Bilgisayarınızda güvenli bir yerde saklayın.",
  invalid:
    "Bu bağlantı geçersiz, süresi dolmuş veya indirme sınırına ulaşmış. Yeni bir bağlantı için işletmeye başvurun.",
  failed: "Dosya şu anda indirilemedi. Biraz sonra tekrar deneyin.",
};

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

export function ExportDownload() {
  // The token lives in the fragment, which browsers never send to a server.
  const token = useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => null,
  );
  const [progress, setState] = useState<State>("ready");
  const state: State = token === "" ? "missing" : progress;

  async function download() {
    setState("loading");
    try {
      const response = await fetch("/api/privacy/v1/export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
        cache: "no-store",
      });
      if (response.status === 404) return setState("invalid");
      if (!response.ok) return setState("failed");
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "cael-kisisel-veriler.json";
      anchor.click();
      URL.revokeObjectURL(url);
      setState("done");
    } catch {
      setState("failed");
    }
  }

  if (token === null) return <div className="mt-8 min-h-11" aria-busy="true" />;
  return (
    <div className="mt-8 grid gap-4">
      {state === "ready" || state === "loading" ? (
        <div>
          <button
            type="button"
            onClick={download}
            disabled={state === "loading"}
            aria-disabled={state === "loading"}
            className="focus-ring min-h-11 rounded-full bg-black px-6 text-white disabled:opacity-60"
          >
            {state === "loading" ? "Hazırlanıyor..." : "Verilerimi indir"}
          </button>
        </div>
      ) : null}
      <p aria-live="polite" role="status" className="text-body">
        {state === "ready" || state === "loading" ? "" : MESSAGES[state]}
      </p>
    </div>
  );
}
