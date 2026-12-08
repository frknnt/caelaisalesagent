"use client";

import {
  ArrowLeft,
  Check,
  Copy,
  Globe,
  MessageSquare,
  Send,
} from "lucide-react";
import Link from "next/link";
import { useActionState, useState, useTransition, type FormEvent } from "react";

import { previewAgentDraft } from "@/app/app/agent/actions";
import { cn } from "@/lib/cn";
import { installGuides } from "@/lib/workspace/assistant-setup";

import { markInstalled, type SetupFormState } from "../actions";
import { WidgetPreview, contrastText } from "./WidgetPreview";
import {
  WizardFrame,
  backButtonClass,
  primaryButtonClass,
} from "./WizardFrame";

type Turn = { from: "visitor" | "agent"; text: string };

export function LaunchStep({
  siteId,
  versionId,
  name,
  welcome,
  starters,
  accent,
  snippet,
  hostname,
  canInstall,
}: {
  siteId: string;
  versionId: string;
  name: string;
  welcome: string;
  starters: string[];
  accent: string;
  /** Null when the setup has no website, so no preview key exists. */
  snippet: string | null;
  hostname: string | null;
  canInstall: boolean;
}) {
  const [phase, setPhase] = useState<"test" | "deploy">("test");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [asking, startAsking] = useTransition();
  const [guide, setGuide] = useState(installGuides[0]!.key);
  const [copied, setCopied] = useState(false);
  const [installState, install, installing] = useActionState(markInstalled, {
    error: null,
  } as SetupFormState);
  const ink = contrastText(accent);

  function ask(message: string) {
    const text = message.trim();
    if (!text || asking) return;
    setError(null);
    setDraft("");
    setTurns((current) => [...current, { from: "visitor", text }]);
    startAsking(async () => {
      const form = new FormData();
      form.set("versionId", versionId);
      form.set("message", text);
      const outcome = await previewAgentDraft(
        { result: null, error: null },
        form,
      );
      if (outcome.result)
        setTurns((current) => [
          ...current,
          { from: "agent", text: outcome.result!.reply },
        ]);
      else setError(outcome.error ?? "Yanıt alınamadı. Tekrar deneyin.");
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    ask(draft);
  }

  if (phase === "test")
    return (
      <WizardFrame
        step="launch"
        progress={0.82}
        title="Temsilciniz hazır, deneyin"
        subtitle="İşletmenizle ilgili bir soru sorun; müşterilere nasıl yanıt verdiğini görün."
        footer={
          <>
            <Link
              href={`/app/setup?site=${siteId}&step=look`}
              className={backButtonClass}
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              Geri
            </Link>
            <button
              type="button"
              onClick={() => setPhase("deploy")}
              className={primaryButtonClass}
            >
              Devam et
            </button>
          </>
        }
      >
        <div className="border-line bg-mist/60 overflow-hidden rounded-[1.25rem] border">
          <div className="border-line bg-paper flex flex-wrap items-center gap-3 border-b px-4 py-2.5">
            <span aria-hidden="true" className="flex gap-1.5">
              {[0, 1, 2].map((dot) => (
                <span key={dot} className="bg-line size-2.5 rounded-full" />
              ))}
            </span>
            <span className="border-line text-body inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs">
              <Globe aria-hidden="true" className="size-3.5" />
              {hostname ?? "Siteniz"}
            </span>
            <span className="text-body ml-auto text-xs">
              Önizleme: taslak ayarlarla, onaylı bilgiden yanıt verir.
            </span>
          </div>
          <div className="grid gap-6 p-4 sm:p-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
            <div aria-hidden="true" className="hidden space-y-4 xl:block">
              <div className="bg-line/70 h-5 w-28 rounded" />
              <div className="bg-line/70 mt-10 h-8 w-3/4 rounded" />
              <div className="bg-line/70 h-8 w-1/2 rounded" />
              <div className="bg-line/50 h-3 w-2/3 rounded" />
              <div className="bg-line/50 h-3 w-1/2 rounded" />
            </div>
            <div className="flex justify-center xl:justify-end">
              <WidgetPreview
                name={name}
                welcome={welcome}
                starters={starters}
                accent={accent}
              >
                <ol
                  aria-live="polite"
                  aria-label="Deneme sohbeti"
                  className="space-y-3"
                >
                  {turns.map((turn, index) => (
                    <li
                      key={index}
                      className={cn(
                        "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm",
                        turn.from === "visitor"
                          ? "ml-auto rounded-tr-md"
                          : "bg-mist rounded-tl-md",
                      )}
                      style={
                        turn.from === "visitor"
                          ? { background: accent, color: ink }
                          : undefined
                      }
                    >
                      <span className="sr-only">
                        {turn.from === "visitor" ? "Siz: " : `${name}: `}
                      </span>
                      {turn.text}
                    </li>
                  ))}
                  {asking ? (
                    <li className="text-body text-sm">Yanıt hazırlanıyor…</li>
                  ) : null}
                </ol>
                {error ? (
                  <p
                    role="alert"
                    className="text-rose-ink text-sm font-semibold"
                  >
                    {error}
                  </p>
                ) : null}
                <form
                  onSubmit={submit}
                  className="flex items-center gap-2 pt-2"
                >
                  <label htmlFor="test-message" className="sr-only">
                    Deneme mesajı
                  </label>
                  <input
                    id="test-message"
                    value={draft}
                    maxLength={1000}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder="Mesaj yazın…"
                    className="border-line focus-ring min-h-11 min-w-0 flex-1 rounded-full border px-4 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={asking || !draft.trim()}
                    aria-label="Gönder"
                    className="focus-ring grid size-11 shrink-0 place-items-center rounded-full disabled:opacity-40"
                    style={{ background: accent, color: ink }}
                  >
                    <Send aria-hidden="true" className="size-4" />
                  </button>
                </form>
              </WidgetPreview>
            </div>
          </div>
        </div>
        {starters.length ? (
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="text-body text-sm">Şu soruları deneyin:</span>
            {starters.map((starter) => (
              <button
                key={starter}
                type="button"
                onClick={() => ask(starter)}
                disabled={asking}
                className="border-line hover:border-edge focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm"
              >
                <MessageSquare aria-hidden="true" className="size-4" />
                {starter}
              </button>
            ))}
          </div>
        ) : null}
      </WizardFrame>
    );

  const active = installGuides.find((item) => item.key === guide)!;
  return (
    <WizardFrame
      step="launch"
      progress={1}
      title="Temsilcinizi sitenize ekleyin"
      subtitle={
        hostname
          ? `${hostname} için 30 günlük önizleme kodu. Canlıya almak için alan adını doğrulayın.`
          : undefined
      }
      footer={
        <>
          <button
            type="button"
            onClick={() => setPhase("test")}
            className={backButtonClass}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Geri
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/app" className={backButtonClass}>
              Sonra yaparım
            </Link>
            {snippet && canInstall ? (
              <form action={install}>
                <input type="hidden" name="siteId" value={siteId} />
                <button
                  type="submit"
                  disabled={installing}
                  className={primaryButtonClass}
                >
                  {installing ? "Kaydediliyor…" : "Tamam, sitemde"}
                </button>
              </form>
            ) : null}
          </div>
        </>
      }
    >
      {snippet ? (
        <div className="grid gap-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <div>
            <p className="text-body text-xs font-semibold">Web siteniz</p>
            <div
              role="tablist"
              aria-label="Kurulum talimatı"
              className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-1"
            >
              {installGuides.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  id={`guide-${item.key}`}
                  aria-selected={guide === item.key}
                  aria-controls="guide-panel"
                  onClick={() => setGuide(item.key)}
                  className={cn(
                    "focus-ring min-h-11 rounded-xl border px-4 text-left text-sm font-semibold",
                    guide === item.key
                      ? "border-ink"
                      : "border-line hover:border-edge",
                  )}
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>
          <div
            role="tabpanel"
            id="guide-panel"
            aria-labelledby={`guide-${active.key}`}
          >
            <h2 className="text-lg font-semibold">{active.name}</h2>
            <p className="mt-4 text-sm font-semibold">1. Kodu kopyalayın</p>
            <pre className="bg-mist mt-2 overflow-x-auto rounded-xl p-4 text-xs leading-relaxed whitespace-pre-wrap break-all">
              <code>{snippet}</code>
            </pre>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(snippet);
                setCopied(true);
              }}
              className="bg-ink focus-ring mt-3 inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold text-white"
            >
              {copied ? (
                <Check aria-hidden="true" className="size-4" />
              ) : (
                <Copy aria-hidden="true" className="size-4" />
              )}
              {copied ? "Kopyalandı" : "Panoya kopyala"}
            </button>
            <span aria-live="polite" className="sr-only">
              {copied ? "Kod panoya kopyalandı" : ""}
            </span>
            <ol className="mt-6 space-y-2 text-sm" start={2}>
              {active.steps.map((step, index) => (
                <li key={step}>
                  {index + 2}. {step}
                </li>
              ))}
            </ol>
            {installState.error ? (
              <p
                role="alert"
                className="text-rose-ink mt-5 text-sm font-semibold"
              >
                {installState.error}
              </p>
            ) : null}
          </div>
        </div>
      ) : (
        <div role="note" className="bg-mist max-w-2xl rounded-[1.25rem] p-6">
          <h2 className="font-semibold">
            Kurulum kodu için bir web sitesi gerekir
          </h2>
          <p className="text-body mt-2 text-sm">
            Temsilciyi web sitesi adresi vermeden oluşturdunuz. Kurulum
            sayfasından bir alan adı ekleyince kodunuz hazırlanır.
          </p>
          <Link
            href="/app/onboarding"
            className="text-ink mt-3 inline-flex min-h-10 items-center text-sm font-semibold underline underline-offset-4"
          >
            Kurulum sayfasını aç
          </Link>
        </div>
      )}
    </WizardFrame>
  );
}
