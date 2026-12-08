"use client";

import { ArrowLeft, FileText, Globe, Store } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";

import { cn } from "@/lib/cn";
import type { AssistantLine } from "@/lib/workspace/assistant-line";
import { platformQuestions } from "@/lib/workspace/assistant-setup";

import { startSetup, type SetupFormState } from "../actions";
import {
  WizardFrame,
  backButtonClass,
  primaryButtonClass,
} from "./WizardFrame";

const initial: SetupFormState = { error: null };

export function KnowledgeStep({
  line,
  lineLabel,
  defaultSiteName,
  canCreate,
}: {
  line: AssistantLine;
  lineLabel: string;
  defaultSiteName: string;
  canCreate: boolean;
}) {
  const question = platformQuestions[line];
  const [platform, setPlatform] = useState<string | null>(null);
  const [source, setSource] = useState<"website" | "text">("website");
  const [state, action, pending] = useActionState(startSetup, initial);
  const asking = Boolean(question) && platform === null;
  const chosen = question?.platforms.find((item) => item.key === platform);

  if (asking && question)
    return (
      <WizardFrame
        step="knowledge"
        progress={0.08}
        title={line === "ecommerce" ? "Online mağazanız" : "Tesisiniz"}
        subtitle={`${lineLabel} temsilcisi`}
        footer={
          <Link href="/app" className={backButtonClass}>
            <ArrowLeft aria-hidden="true" className="size-4" />
            Vazgeç
          </Link>
        }
      >
        <div className="mx-auto max-w-2xl">
          <h2
            id="platform-question"
            className="text-xl font-semibold tracking-tight"
          >
            {question.question}
          </h2>
          <p className="text-body mt-1 text-sm">
            Doğrudan bağlantılar planlanıyor. Seçiminizi kaydediyoruz; temsilci
            şimdilik web sitenizden ve verdiğiniz bilgilerden öğrenir.
          </p>
          <ul
            aria-labelledby="platform-question"
            className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            {question.platforms.map((item) => (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={() => setPlatform(item.key)}
                  className="border-line hover:border-edge focus-ring flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 text-left text-sm font-semibold"
                >
                  <span
                    aria-hidden="true"
                    className="bg-mist grid size-8 shrink-0 place-items-center rounded-lg text-xs font-bold"
                  >
                    {item.name.slice(0, 2)}
                  </span>
                  {item.name}
                </button>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => setPlatform("none")}
                className="border-line text-body hover:border-edge focus-ring flex min-h-14 w-full items-center justify-center rounded-xl border px-4 text-sm font-semibold"
              >
                {question.noneLabel}
              </button>
            </li>
          </ul>
        </div>
      </WizardFrame>
    );

  return (
    <WizardFrame
      step="knowledge"
      progress={0.16}
      title="İlk temsilcinizi oluşturalım"
      subtitle="Temsilcinize bilgisini verin"
      footer={
        <>
          {question ? (
            <button
              type="button"
              onClick={() => setPlatform(null)}
              className={backButtonClass}
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              Geri
            </button>
          ) : (
            <Link href="/app" className={backButtonClass}>
              <ArrowLeft aria-hidden="true" className="size-4" />
              Vazgeç
            </Link>
          )}
          <button
            type="submit"
            form="knowledge-form"
            disabled={pending || !canCreate}
            className={primaryButtonClass}
          >
            {pending ? "Oluşturuluyor…" : "Temsilcimi oluştur"}
          </button>
        </>
      }
    >
      <form
        id="knowledge-form"
        action={action}
        aria-busy={pending}
        className="mx-auto max-w-3xl"
      >
        <input type="hidden" name="line" value={line} />
        <input type="hidden" name="source" value={source} />
        {platform ? (
          <input type="hidden" name="platform" value={platform} />
        ) : null}

        <p className="text-body max-w-xl">
          Temsilciniz işletmeniz hakkında bildikleriyle yanıt verir. Bu bilginin
          nerede olduğunu gösterin.
        </p>
        {chosen ? (
          <p className="bg-mist mt-4 inline-flex flex-wrap items-center gap-2 rounded-full px-3 py-1.5 text-sm">
            <Store aria-hidden="true" className="size-4" />
            {chosen.name}
            <span className="bg-paper rounded-full px-2 py-px text-xs font-semibold">
              Doğrudan bağlantı planlanıyor
            </span>
          </p>
        ) : null}

        {!canCreate ? (
          <p
            role="note"
            className="bg-amber-soft mt-5 rounded-xl px-4 py-3 text-sm"
          >
            Temsilciyi yalnız çalışma alanı sahibi veya yöneticisi kurabilir.
          </p>
        ) : null}

        <label className="mt-6 block text-sm font-semibold" htmlFor="siteName">
          İşletme adı
        </label>
        <input
          id="siteName"
          name="siteName"
          required
          minLength={2}
          maxLength={120}
          defaultValue={defaultSiteName}
          className="border-line focus-ring mt-2 min-h-12 w-full rounded-xl border px-4"
        />

        <div className="border-ink mt-6 rounded-[1.25rem] border-2 p-5 sm:p-6">
          {source === "website" ? (
            <>
              <label className="block text-sm font-semibold" htmlFor="website">
                Web sitenizin adresi
              </label>
              <div className="relative mt-2">
                <Globe
                  aria-hidden="true"
                  className="text-body pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2"
                />
                <input
                  id="website"
                  name="website"
                  inputMode="url"
                  autoComplete="url"
                  placeholder="ornek.com"
                  required
                  aria-describedby="website-help"
                  className="border-line focus-ring min-h-13 w-full rounded-xl border pr-4 pl-12"
                />
              </div>
              <p id="website-help" className="text-body mt-3 text-sm">
                Bu adres için 30 günlük önizleme kurulum kodu hazırlanır. Site,
                alan adınız doğrulandıktan sonra Bilgi sayfasından taranır.
              </p>
            </>
          ) : (
            <>
              <label
                className="block text-sm font-semibold"
                htmlFor="knowledge"
              >
                İşletmenizi anlatın
              </label>
              <textarea
                id="knowledge"
                name="knowledge"
                required
                minLength={20}
                maxLength={20000}
                rows={7}
                placeholder="Ne sunuyorsunuz, kimlere hizmet veriyorsunuz, sık sorulan sorular ve yanıtları…"
                aria-describedby="knowledge-help"
                className="border-line focus-ring mt-2 w-full rounded-xl border px-4 py-3"
              />
              <p id="knowledge-help" className="text-body mt-3 text-sm">
                Metin işlenir ve Bilgi sayfasında onayınızı bekler. Onaylı bilgi
                olmadan temsilci yanıt uydurmaz.
              </p>
            </>
          )}
        </div>

        <p className="text-body mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {source === "website" ? "Web siteniz yok mu?" : "Web siteniz var mı?"}
          <button
            type="button"
            onClick={() => setSource(source === "website" ? "text" : "website")}
            className={cn(
              "focus-ring text-ink inline-flex min-h-10 items-center gap-1.5 font-semibold underline underline-offset-4",
            )}
          >
            {source === "website" ? (
              <>
                <FileText aria-hidden="true" className="size-4" />
                Metin veya SSS ile oluşturun
              </>
            ) : (
              <>
                <Globe aria-hidden="true" className="size-4" />
                Web sitesi adresiyle oluşturun
              </>
            )}
          </button>
        </p>
        <p className="text-body mt-1 text-sm">
          PDF ve Word belgelerini temsilci oluştuktan sonra Bilgi sayfasından
          yükleyebilirsiniz.
        </p>

        {state.error ? (
          <p role="alert" className="text-rose-ink mt-5 text-sm font-semibold">
            {state.error}
          </p>
        ) : null}
      </form>
    </WizardFrame>
  );
}
