"use client";

import { useActionState } from "react";

import { SubmitButton } from "@/components/forms/SubmitButton";

import { optimizerAction, type OptimizerState } from "../actions";

const initial: OptimizerState = {
  status: "idle",
  message: "",
  hits: [],
  keywordOnly: false,
};

const inputClass =
  "focus-ring border-line bg-paper min-h-11 w-full rounded-xl border px-4 py-3";

export function Optimizer({
  sites,
  defaultSite,
}: {
  sites: Array<{ id: string; name: string }>;
  defaultSite: string;
}) {
  const [state, action] = useActionState(optimizerAction, initial);
  return (
    <section
      aria-labelledby="optimizer-title"
      className="border-line bg-paper rounded-[1.25rem] border p-5 sm:p-6"
    >
      <h2 id="optimizer-title" className="text-lg font-medium">
        Optimize edici
      </h2>
      <p className="text-body mt-2 max-w-2xl">
        Bir ziyaretçi mesajı yazın; asistanın yanıt verirken okuyacağı onaylı ve
        güncel kaynak parçalarını görün. Yanıt üretilmez, hiçbir şey
        kaydedilmez.
      </p>
      <form action={action} className="mt-4 grid gap-4 sm:max-w-2xl">
        <label className="grid gap-1 text-sm font-medium" htmlFor="opt-site">
          Site
        </label>
        <select
          id="opt-site"
          className={inputClass}
          name="siteId"
          defaultValue={defaultSite}
          required
        >
          {sites.map((site) => (
            <option key={site.id} value={site.id}>
              {site.name}
            </option>
          ))}
        </select>
        <label className="grid gap-1 text-sm font-medium" htmlFor="opt-msg">
          Ziyaretçi mesajı
        </label>
        <textarea
          id="opt-msg"
          className={`${inputClass} min-h-24`}
          name="message"
          minLength={2}
          maxLength={500}
          required
        />
        <div>
          <SubmitButton label="Kaynakları bul" pendingLabel="Aranıyor…" />
        </div>
      </form>
      {state.status !== "idle" ? (
        <div className="mt-5" role="status">
          <p className={state.status === "error" ? "text-red-800" : ""}>
            {state.message}
          </p>
          {state.keywordOnly ? (
            <p className="text-muted mt-1 text-sm">
              Anlam araması şu an kullanılamıyor; yalnız kelime eşleşmesi
              gösteriliyor.
            </p>
          ) : null}
        </div>
      ) : null}
      {state.hits.length ? (
        <ol className="mt-4 grid gap-3" aria-label="Bulunan kaynak parçaları">
          {state.hits.map((hit, index) => (
            <li
              key={`${hit.sourceId}-${index}`}
              className="border-line rounded-xl border bg-paper p-4"
            >
              <p className="font-medium">
                {index + 1}. {hit.title}
              </p>
              {hit.url ? (
                <p className="text-muted mt-1 text-sm break-all">{hit.url}</p>
              ) : null}
              <p className="mt-2 text-sm">{hit.snippet}</p>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
