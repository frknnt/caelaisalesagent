"use client";

import { CircleHelp } from "lucide-react";
import { useMemo, useState } from "react";

import { buildSystemPrompt } from "@/lib/agent/prompt";
import {
  parseTopics,
  type AgentTone,
  type HandoffPolicy,
} from "@/lib/agent-settings/types";
import { cn } from "@/lib/cn";

const field =
  "border-edge focus-ring min-h-11 w-full rounded-xl border bg-paper px-3 py-2 text-sm disabled:bg-fog";

const toneOptions: Array<{ value: AgentTone; label: string; detail: string }> =
  [
    {
      value: "professional",
      label: "Müşteri desteği",
      detail: "Profesyonel ve açıklayıcı",
    },
    {
      value: "friendly",
      label: "Samimi rehber",
      detail: "Sıcak ve kolay anlaşılır",
    },
    {
      value: "concise",
      label: "Hızlı nitelendirme",
      detail: "Kısa ve doğrudan",
    },
    {
      value: "consultative",
      label: "Satış danışmanı",
      detail: "İhtiyacı netleştiren",
    },
  ];

const handoffOptions: Array<{ value: HandoffPolicy; label: string }> = [
  { value: "always_offer", label: "Her zaman temsilci sun" },
  { value: "risk_or_request", label: "Riskte veya ziyaretçi isteğinde" },
  { value: "request_only", label: "Yalnız ziyaretçi isteğinde" },
];

export function RoleBehaviorEditor({
  siteName,
  initialAgentName,
  initialTone,
  initialWelcomeMessage,
  initialForbiddenTopics,
  initialHandoffPolicy,
  canManage,
}: {
  siteName: string;
  initialAgentName: string;
  initialTone: AgentTone;
  initialWelcomeMessage: string;
  initialForbiddenTopics: string[];
  initialHandoffPolicy: HandoffPolicy;
  canManage: boolean;
}) {
  const [mode, setMode] = useState<"preset" | "custom">("preset");
  const [agentName, setAgentName] = useState(initialAgentName);
  const [tone, setTone] = useState(initialTone);
  const [welcomeMessage, setWelcomeMessage] = useState(initialWelcomeMessage);
  const [forbiddenTopics, setForbiddenTopics] = useState(
    initialForbiddenTopics.join("\n"),
  );
  const [handoffPolicy, setHandoffPolicy] = useState(initialHandoffPolicy);

  const prompt = useMemo(
    () =>
      buildSystemPrompt({
        agentName: agentName.trim() || "Cael AI",
        siteName,
        toolNames: ["[bu turda izin verilen doğrulanmış araçlar]"],
        tone,
        forbiddenTopics: parseTopics(forbiddenTopics),
        handoffPolicy,
      }),
    [agentName, forbiddenTopics, handoffPolicy, siteName, tone],
  );
  const estimatedTokens = Math.ceil(prompt.length / 4);
  const promptScale = Math.min(100, Math.round((estimatedTokens / 2400) * 100));
  const lengthLabel =
    estimatedTokens <= 1200
      ? "Kompakt"
      : estimatedTokens <= 2000
        ? "Dengeli"
        : "Uzun";

  return (
    <section
      role="region"
      aria-labelledby="role-behavior-title"
      className="grid gap-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="role-behavior-title" className="text-2xl font-medium">
            Rol tanımı
          </h2>
          <p className="text-body mt-1 text-sm">
            Rol seçimi, runtime güvenlik kurallarını değiştirmeden yanıt tarzını
            ve kapsam sınırlarını belirler.
          </p>
        </div>
        <div
          role="tablist"
          aria-label="Rol tanımı modu"
          className="bg-mist inline-flex rounded-full p-1"
        >
          {(
            [
              ["preset", "Önceden tanımlı rol"],
              ["custom", "Özel rol tanımı"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              aria-controls={`role-panel-${value}`}
              onClick={() => setMode(value)}
              className={cn(
                "focus-ring min-h-11 rounded-full px-4 text-sm font-semibold transition-colors",
                mode === value
                  ? "bg-night text-white"
                  : "text-body hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {mode === "custom" ? (
        <>
          <input type="hidden" name="agentName" value={agentName} />
          <input type="hidden" name="tone" value={tone} />
          <input type="hidden" name="welcomeMessage" value={welcomeMessage} />
          <input type="hidden" name="handoffPolicy" value={handoffPolicy} />
        </>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(17rem,0.72fr)_minmax(0,1.5fr)]">
        <fieldset
          disabled={!canManage || mode === "custom"}
          aria-describedby={
            mode === "custom" ? "preset-disabled-help" : undefined
          }
          className="border-line grid content-start gap-4 rounded-[1.25rem] border p-5 disabled:opacity-60"
        >
          <legend className="sr-only">Önceden tanımlı rol ayarları</legend>
          {mode === "custom" ? (
            <p id="preset-disabled-help" className="text-body text-xs">
              Temel rol alanları özel talimat düzenlenirken korunur.
            </p>
          ) : null}
          <label className="grid gap-1.5 text-sm font-semibold">
            AI temsilcisi adı
            <input
              className={field}
              name="agentName"
              minLength={2}
              maxLength={80}
              required
              value={agentName}
              onChange={(event) => setAgentName(event.target.value)}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            <span className="flex items-center gap-2">
              Rol
              <CircleHelp aria-hidden="true" className="text-body size-4" />
            </span>
            <select
              className={field}
              name="tone"
              value={tone}
              onChange={(event) => setTone(event.target.value as AgentTone)}
            >
              {toneOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label} — {option.detail}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            Site bağlamı
            <input className={field} value={siteName} readOnly />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            Karşılama mesajı
            <textarea
              className={`${field} min-h-28 resize-y`}
              name="welcomeMessage"
              minLength={10}
              maxLength={500}
              required
              value={welcomeMessage}
              onChange={(event) => setWelcomeMessage(event.target.value)}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            İnsan devri politikası
            <select
              className={field}
              name="handoffPolicy"
              value={handoffPolicy}
              onChange={(event) =>
                setHandoffPolicy(event.target.value as HandoffPolicy)
              }
            >
              {handoffOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {mode === "preset" ? (
            <label className="grid gap-1.5 text-sm font-semibold">
              Kapsam dışı konular
              <textarea
                className={`${field} min-h-24 resize-y`}
                name="forbiddenTopics"
                value={forbiddenTopics}
                onChange={(event) => setForbiddenTopics(event.target.value)}
                placeholder="Her satıra bir konu, en fazla 30 konu"
              />
            </label>
          ) : null}
        </fieldset>

        <section
          id={`role-panel-${mode}`}
          role="tabpanel"
          aria-label={
            mode === "preset"
              ? "Oluşturulan istem önizlemesi"
              : "Özel rol tanımı"
          }
          className="border-line flex min-h-[32rem] min-w-0 flex-col rounded-[1.25rem] border p-5"
        >
          {mode === "preset" ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">Oluşturulan istem önizlemesi</h3>
                <span className="bg-mist rounded-full px-3 py-1 text-xs font-semibold">
                  Salt okunur
                </span>
              </div>
              <pre className="bg-mist mt-3 min-h-0 flex-1 overflow-auto rounded-xl p-4 font-sans text-sm leading-6 whitespace-pre-wrap">
                {prompt}
              </pre>
            </>
          ) : (
            <>
              <h3 className="font-semibold">
                Özel kapsam ve davranış sınırları
              </h3>
              <p className="text-body mt-1 text-sm">
                Her satıra kaçınılacak bir konu veya insana devredilecek bir
                sınır yazın. Güvenlik, kaynak ve araç kuralları değiştirilemez.
              </p>
              <textarea
                name="forbiddenTopics"
                aria-label="Özel kapsam ve davranış sınırları"
                value={forbiddenTopics}
                onChange={(event) => setForbiddenTopics(event.target.value)}
                disabled={!canManage}
                maxLength={3600}
                className="border-edge focus-ring mt-4 min-h-[24rem] flex-1 resize-y rounded-xl border p-4 text-sm leading-6 disabled:bg-fog"
                placeholder="Örneğin:\nHukuki tavsiye\nKesin getiri vaadi\nOnaysız fiyat bilgisi"
              />
              <p className="text-body mt-2 text-right text-xs">
                {forbiddenTopics.length.toLocaleString("tr-TR")} / 3.600
                karakter
              </p>
            </>
          )}

          <div className="mt-4">
            <div className="bg-fog h-2 overflow-hidden rounded-full">
              <span
                aria-hidden="true"
                className="bg-mint block h-full rounded-full transition-[width]"
                style={{ width: `${Math.max(4, promptScale)}%` }}
              />
            </div>
            <div className="text-body mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                ~{estimatedTokens.toLocaleString("tr-TR")} token · tahmini
              </span>
              <span className="text-mint-ink font-semibold">
                ● {lengthLabel}
              </span>
            </div>
            <p className="text-body mt-2 text-xs">
              Araçlar ve form durumu çalışma anında bu özete dinamik eklenir.
            </p>
          </div>
        </section>
      </div>
    </section>
  );
}
