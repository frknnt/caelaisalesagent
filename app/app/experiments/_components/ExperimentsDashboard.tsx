import { Panel } from "@/components/ui/Panel";
import type { ExperimentAnalysis } from "@/lib/experiments/stats";
import type { Experiment } from "@/lib/experiments/types";
import {
  approveExperimentWinner,
  createExperimentDraft,
  refreshExperimentResults,
  rollbackExperiment,
  setExperimentPaused,
  startExperiment,
} from "../actions";

const percent = (value: number | null) =>
  value === null
    ? "Veri yok"
    : new Intl.NumberFormat("tr-TR", {
        style: "percent",
        maximumFractionDigits: 1,
      }).format(value);
const signed = (value: number) =>
  `${value >= 0 ? "+" : ""}${(value * 100).toFixed(1)} puan`;
const money = (minor: number, currency: string) =>
  new Intl.NumberFormat("tr-TR", { style: "currency", currency }).format(
    minor / 100,
  );

const statusLabel: Record<Experiment["status"], string> = {
  draft: "Taslak",
  running: "Çalışıyor",
  paused: "Duraklatıldı – ziyaretçiler mevcut soruyu görür",
  rolled_back: "Geri alındı – ziyaretçiler mevcut soruyu görür",
  completed: "Kazanan yayınlandı",
};
const signalLabel = {
  insufficient_sample: "Karşılaştırma için henüz yeterli veri yok",
  no_clear_difference: "Kontrole göre belirgin fark yok",
  likely_better: "Kontrolden muhtemelen daha iyi",
  likely_worse: "Kontrolden muhtemelen daha kötü",
  directional_only: "Yalnızca yön göstergesi (gelir)",
} as const;
const metricLabels: Record<string, string> = {
  qualified: "nitelikli müşteri oranı",
  revenue: "kazanılan gelir",
  completion: "tamamlama",
  booking: "randevu",
};
const decisionLabels: Record<string, string> = {
  created: "oluşturuldu",
  started: "başlatıldı",
  paused: "duraklatıldı",
  resumed: "devam ettirildi",
  refreshed: "sonuçlar yenilendi",
  winner_approved: "kazanan onaylandı",
  rolled_back: "geri alındı",
};

const button =
  "focus-ring min-h-11 rounded-full border border-black px-4 text-sm font-semibold";
const input =
  "focus-ring border-line mt-2 min-h-11 w-full rounded-lg border bg-white px-3";

export function ExperimentsDashboard({
  experiments,
  sites,
  canManage,
  canApprove,
}: {
  experiments: Array<{ experiment: Experiment; analysis: ExperimentAnalysis }>;
  sites: Array<{ id: string; name: string }>;
  canManage: boolean;
  canApprove: boolean;
}) {
  return (
    <div className="space-y-6">
      <header>
        <p className="text-label text-accent">Soru düzeyinde CRO</p>
        <h1 className="display-md mt-2 font-normal">Deneyler</h1>
        <p className="text-body mt-3 max-w-2xl">
          Aynı anda tek bir soruyu test edin. Her ziyaretçi aynı varyantı görür,
          sonuçlar yalnızca gösterimden sonra sayılır ve kazanan otomatik olarak
          değil, çalışma alanı sahibi veya yöneticisi tarafından yayınlanır.
        </p>
      </header>
      {experiments.length ? (
        experiments.map(({ experiment, analysis }) => (
          <ExperimentCard
            key={experiment.id}
            experiment={experiment}
            analysis={analysis}
            canManage={canManage}
            canApprove={canApprove}
          />
        ))
      ) : (
        <Panel>
          <div className="rounded-card border-line bg-paper border p-6">
            <h2 className="display-sm">Henüz deney yok</h2>
            <p className="text-body mt-2">
              Aşağıdan taslak oluşturun. Deneyi başlatana kadar ziyaretçiler
              için hiçbir şey değişmez.
            </p>
          </div>
        </Panel>
      )}
      {canManage && sites.length ? <CreateDraftForm sites={sites} /> : null}
    </div>
  );
}

function ExperimentCard({
  experiment,
  analysis,
  canManage,
  canApprove,
}: {
  experiment: Experiment;
  analysis: ExperimentAnalysis;
  canManage: boolean;
  canApprove: boolean;
}) {
  const live =
    experiment.status === "running" || experiment.status === "paused";
  const headingId = `experiment-${experiment.id}`;
  const winner = experiment.variants.find(
    (item) => item.id === experiment.winnerVariantId,
  );
  return (
    <Panel>
      <section
        aria-labelledby={headingId}
        className="rounded-card border-line bg-paper space-y-5 border p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-caption">
              {experiment.key} · sürüm {experiment.version} · soru{" "}
              <code>{experiment.targetFieldKey}</code>
            </p>
            <h2 id={headingId} className="display-sm mt-1">
              {experiment.name}
            </h2>
            {experiment.hypothesis ? (
              <p className="text-body mt-1">{experiment.hypothesis}</p>
            ) : null}
          </div>
          <p className="border-line rounded-full border px-3 py-1 text-sm font-semibold">
            {statusLabel[experiment.status]}
          </p>
        </div>
        <p className="text-sm">
          Birincil metrik:{" "}
          <strong>
            {experiment.primaryMetric === "qualified"
              ? "nitelikli müşteri oranı"
              : "kazanılan gelir"}
          </strong>
          . İkincil:{" "}
          {experiment.secondaryMetrics
            .map((metric) => metricLabels[metric] ?? metric)
            .join(", ") || "yok"}
          . Minimum örneklem: varyant başına {experiment.minSamplePerVariant}{" "}
          gösterim alan ziyaretçi.
        </p>
        {live && !analysis.sampleReady ? (
          <div
            role="status"
            className="rounded-card border border-amber-300 bg-amber-50 p-4 text-sm"
          >
            <strong>Düşük örneklem.</strong>{" "}
            {analysis.lowSampleVariants.join(", ")} varyantları
            {experiment.minSamplePerVariant} gösterim alan ziyaretçi eşiğinin
            altında. Farklar henüz güvenilir değil ve kazanan yayınlanamaz.
          </div>
        ) : null}
        {experiment.status === "draft" ? (
          <ul className="text-sm">
            {experiment.variants.map((variant) => (
              <li key={variant.id}>
                {variant.name} ({variant.weight / 100}%):{" "}
                {variant.isControl
                  ? "mevcut soru"
                  : `“${variant.config.label ?? variant.config.helpText ?? variant.config.placeholder ?? ""}”`}
              </li>
            ))}
          </ul>
        ) : (
          <ResultsTable experiment={experiment} analysis={analysis} />
        )}
        {experiment.status !== "draft" ? (
          <p className="text-caption max-w-3xl">
            <strong>Güven notu:</strong> {analysis.confidenceNote}
          </p>
        ) : null}
        {experiment.status === "completed" && winner ? (
          <p className="text-sm">
            Yayınlanan kazanan: <strong>{winner.name}</strong>
            {experiment.winnerNote ? ` — ${experiment.winnerNote}` : ""}
          </p>
        ) : null}
        {experiment.status === "rolled_back" && experiment.rollbackReason ? (
          <p className="text-sm">
            Geri alma nedeni: {experiment.rollbackReason}
          </p>
        ) : null}
        {canManage ? (
          <Actions
            experiment={experiment}
            analysis={analysis}
            canApprove={canApprove}
          />
        ) : null}
        {experiment.decisions.length ? (
          <details>
            <summary className="focus-ring inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold">
              Karar geçmişi ({experiment.decisions.length})
            </summary>
            <ol className="mt-2 space-y-1 text-sm">
              {experiment.decisions.map((decision) => (
                <li key={`${decision.action}-${decision.createdAt}`}>
                  <time dateTime={decision.createdAt}>
                    {new Date(decision.createdAt).toISOString().slice(0, 16)}Z
                  </time>{" "}
                  {decisionLabels[decision.action] ??
                    decision.action.replace("_", " ")}
                  {decision.note ? `: ${decision.note}` : ""}
                </li>
              ))}
            </ol>
          </details>
        ) : null}
      </section>
    </Panel>
  );
}

function ResultsTable({
  experiment,
  analysis,
}: {
  experiment: Experiment;
  analysis: ExperimentAnalysis;
}) {
  return (
    <div
      className="overflow-x-auto"
      role="region"
      aria-label={`${experiment.name} sonuçları`}
      tabIndex={0}
    >
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="sr-only">
          Varyant başına sonuçlar; gösterim alan ziyaretçi başına sayılır
        </caption>
        <thead>
          <tr className="border-line border-b">
            <th scope="col" className="py-2 pr-3">
              Varyant
            </th>
            <th scope="col" className="py-2 pr-3">
              Gösterim
            </th>
            <th scope="col" className="py-2 pr-3">
              Nitelikli oranı
            </th>
            <th scope="col" className="py-2 pr-3">
              Tamamlama
            </th>
            <th scope="col" className="py-2 pr-3">
              Randevu
            </th>
            <th scope="col" className="py-2 pr-3">
              Gelir / gösterim
            </th>
            <th scope="col" className="py-2">
              Kontrole göre sinyal
            </th>
          </tr>
        </thead>
        <tbody>
          {experiment.stats.map((row) => {
            const comparison = analysis.comparisons.find(
              (item) => item.variantKey === row.variantKey,
            );
            const revenue = analysis.revenuePerExposed.filter(
              (item) => item.variantKey === row.variantKey,
            );
            return (
              <tr key={row.variantId} className="border-line border-b">
                <th scope="row" className="py-2 pr-3 font-semibold">
                  {row.variantKey}
                  {row.isControl ? " (kontrol)" : ""}
                </th>
                <td className="py-2 pr-3 tabular-nums">{row.exposed}</td>
                <td className="py-2 pr-3 tabular-nums">
                  {percent(row.exposed ? row.qualified / row.exposed : null)}
                </td>
                <td className="py-2 pr-3 tabular-nums">
                  {percent(row.exposed ? row.completion / row.exposed : null)}
                </td>
                <td className="py-2 pr-3 tabular-nums">
                  {percent(row.exposed ? row.booking / row.exposed : null)}
                </td>
                <td className="py-2 pr-3 tabular-nums">
                  {revenue.length
                    ? revenue
                        .map((item) =>
                          money(item.minorPerExposed, item.currency),
                        )
                        .join(" · ")
                    : "Veri yok"}
                </td>
                <td className="py-2">
                  {row.isControl
                    ? "Temel değer"
                    : comparison
                      ? `${signalLabel[comparison.signal]}${
                          comparison.difference !== null && comparison.interval
                            ? ` (${signed(comparison.difference)}, aralık ${signed(comparison.interval[0])} – ${signed(comparison.interval[1])})`
                            : ""
                        }`
                      : "Veri yok"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Actions({
  experiment,
  analysis,
  canApprove,
}: {
  experiment: Experiment;
  analysis: ExperimentAnalysis;
  canApprove: boolean;
}) {
  const live =
    experiment.status === "running" || experiment.status === "paused";
  if (experiment.status === "draft")
    return (
      <form action={startExperiment}>
        <input type="hidden" name="experimentId" value={experiment.id} />
        <button className={button} type="submit">
          Deneyi başlat
        </button>
      </form>
    );
  if (!live) return null;
  return (
    <div className="border-line space-y-4 border-t pt-4">
      <div className="flex flex-wrap gap-3">
        <form action={setExperimentPaused}>
          <input type="hidden" name="experimentId" value={experiment.id} />
          <input
            type="hidden"
            name="paused"
            value={experiment.status === "running" ? "true" : "false"}
          />
          <button className={button} type="submit">
            {experiment.status === "running"
              ? "Deneyi duraklat"
              : "Deneye devam et"}
          </button>
        </form>
        <form action={refreshExperimentResults}>
          <input type="hidden" name="experimentId" value={experiment.id} />
          <button className={button} type="submit">
            Sonuçları yenile
          </button>
        </form>
      </div>
      <form
        action={rollbackExperiment}
        className="flex flex-wrap items-end gap-3"
      >
        <input type="hidden" name="experimentId" value={experiment.id} />
        <label className="min-w-64 flex-1">
          <span className="text-label block">Geri alma nedeni</span>
          <input
            className={input}
            name="reason"
            required
            minLength={3}
            maxLength={300}
          />
        </label>
        <button className={button} type="submit">
          Mevcut soruya geri dön
        </button>
      </form>
      {canApprove ? (
        analysis.sampleReady ? (
          <form
            action={approveExperimentWinner}
            className="grid gap-3 md:grid-cols-2"
            aria-label={`${experiment.name} için kazananı yayınla`}
          >
            <input type="hidden" name="experimentId" value={experiment.id} />
            <label>
              <span className="text-label block">Yayınlanacak kazanan</span>
              <select className={input} name="variantId" required>
                {experiment.variants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="text-label block">Karar notu</span>
              <input
                className={input}
                name="note"
                required
                minLength={3}
                maxLength={500}
              />
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm md:col-span-2">
              <input type="checkbox" name="acknowledge" required /> Güven notunu
              okudum ve bu sonucun bir tahmin olduğunu kabul ediyorum.
            </label>
            <div>
              <button
                className="focus-ring min-h-11 rounded-full bg-black px-5 text-sm font-semibold text-white"
                type="submit"
              >
                Kazananı yayınla
              </button>
            </div>
          </form>
        ) : (
          <p className="text-sm">
            Her varyant {experiment.minSamplePerVariant} gösterim alan
            ziyaretçiye ulaştığında kazanan yayınlanabilir.
          </p>
        )
      ) : (
        <p className="text-sm">
          Kazananı yalnızca çalışma alanı sahibi veya yöneticisi yayınlayabilir.
        </p>
      )}
    </div>
  );
}

function CreateDraftForm({
  sites,
}: {
  sites: Array<{ id: string; name: string }>;
}) {
  return (
    <Panel>
      <section
        aria-labelledby="create-experiment-title"
        className="rounded-card border-line bg-paper border p-6"
      >
        <p className="text-label text-accent">Yeni taslak</p>
        <h2 id="create-experiment-title" className="display-sm mt-2">
          Tek soru için yeni metni test et
        </h2>
        <p className="text-body mt-2">
          Kontrol varyantı yayındaki soruyu korur. Başlatılan sürüm dondurulur;
          değişiklikler yeni sürüm oluşturur.
        </p>
        <form
          action={createExperimentDraft}
          className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3"
        >
          <label>
            <span className="text-label block">Site</span>
            <select className={input} name="siteId" required>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="text-label block">Deney anahtarı</span>
            <input
              className={input}
              name="experimentKey"
              required
              pattern="[a-z][a-z0-9_\-]{1,63}"
            />
          </label>
          <label>
            <span className="text-label block">Ad</span>
            <input
              className={input}
              name="name"
              required
              minLength={2}
              maxLength={120}
            />
          </label>
          <label>
            <span className="text-label block">Soru anahtarı</span>
            <input
              className={input}
              name="targetFieldKey"
              required
              pattern="[a-z][a-z0-9_\-]{0,63}"
            />
          </label>
          <label>
            <span className="text-label block">Birincil metrik</span>
            <select className={input} name="primaryMetric">
              <option value="qualified">Nitelikli müşteri oranı</option>
              <option value="revenue">Kazanılan gelir</option>
            </select>
          </label>
          <label>
            <span className="text-label block">Yeni soru etiketi</span>
            <input
              className={input}
              name="variantLabel"
              required
              maxLength={240}
            />
          </label>
          <label className="md:col-span-2 xl:col-span-3">
            <span className="text-label block">Hipotez</span>
            <input className={input} name="hypothesis" maxLength={500} />
          </label>
          <div>
            <button className={button} type="submit">
              Taslak oluştur
            </button>
          </div>
        </form>
      </section>
    </Panel>
  );
}
