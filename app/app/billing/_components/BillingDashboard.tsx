import Link from "next/link";

import { Panel } from "@/components/ui/Panel";
import type { BillingOverview, BillingUsage } from "@/lib/billing/types";

const LABELS: Record<string, string> = {
  agent: "AI temsilcileri",
  site: "Siteler",
  message: "Mesajlar",
  ingestion: "İçeri aktarma işleri",
  storage: "Depolama",
  seat: "Kullanıcılar",
  connector: "Bağlayıcılar",
};

const STATUS_LABELS: Record<string, string> = {
  active: "Aktif",
  grace: "Ek süre",
  paused: "Duraklatıldı",
  cancelled: "İptal edildi",
};

function amount(item: BillingUsage, value: number) {
  if (item.metric !== "storage")
    return new Intl.NumberFormat("tr-TR").format(value);
  return new Intl.NumberFormat("tr-TR", {
    style: "unit",
    unit: "megabyte",
    maximumFractionDigits: 1,
  }).format(value / 1_048_576);
}

export function BillingDashboard({ overview }: { overview: BillingOverview }) {
  const planName =
    overview.planName === "Manual invoice"
      ? "Manuel fatura"
      : overview.planName;
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-label text-accent">Plan ve kullanım</p>
          <h1 className="display-md mt-2 font-normal">
            Faturalandırma kontrolleri
          </h1>
          <p className="text-body mt-3 max-w-2xl">
            Ölçümlenen her işlem çalışmadan önce kontrol edilir. Faturalandırma
            Cael dışında yürütülse bile kullanım verisi belirleyici olmaya devam
            eder.
          </p>
        </div>
        <Link className="focus-ring text-link min-h-11" href="/app">
          Çalışma alanına dön
        </Link>
      </header>

      <Panel>
        <section
          className="rounded-card border-line bg-paper border p-6"
          aria-labelledby="subscription-title"
        >
          <p className="text-label text-accent">Mevcut abonelik</p>
          <h2 id="subscription-title" className="display-sm mt-2">
            {planName}
          </h2>
          <dl className="mt-5 grid gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-label">Durum</dt>
              <dd className="mt-1">{STATUS_LABELS[overview.status]}</dd>
            </div>
            <div>
              <dt className="text-label">Faturalandırma modu</dt>
              <dd className="mt-1">
                {overview.billingMode === "manual_invoice"
                  ? "Manuel fatura"
                  : "Faturalandırma sağlayıcısı"}
              </dd>
            </div>
            <div>
              <dt className="text-label">Defter kayıtları</dt>
              <dd className="mt-1 tabular-nums">{overview.ledgerEntries}</dd>
            </div>
          </dl>
          {overview.billingMode === "manual_invoice" ? (
            <p className="text-caption border-line mt-5 border-t pt-4">
              Manuel fatura modunda ödeme ve portal bilinçli olarak
              kullanılamaz. Ödeme durumu yetkili faturalandırma operatörü
              tarafından doğrulanır; Cael bunu hiçbir zaman tahmin etmez.
            </p>
          ) : null}
        </section>
      </Panel>

      <section
        aria-label="Hakka göre kullanım"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {overview.usage.map((item) => {
          const ceiling =
            item.hardLimit === null ? null : item.hardLimit + item.graceAmount;
          const percent =
            ceiling && ceiling > 0
              ? Math.min(100, (item.used / ceiling) * 100)
              : 0;
          return (
            <Panel key={item.metric}>
              <article className="rounded-card border-line bg-paper border p-5">
                <p className="text-label">{LABELS[item.metric]}</p>
                <p className="display-sm mt-3 tabular-nums">
                  {amount(item, item.used)}
                  <span className="text-caption ml-2 font-normal">
                    /{" "}
                    {ceiling === null
                      ? "Kesin sınır yok"
                      : amount(item, ceiling)}
                  </span>
                </p>
                <div
                  className="mt-4 h-2 overflow-hidden rounded-full bg-black/5"
                  aria-hidden="true"
                >
                  <div
                    className="h-full rounded-full bg-black"
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <p className="text-caption mt-3">
                  {item.softLimit === null
                    ? "Uyarı eşiği yok"
                    : `${amount(item, item.softLimit)} değerinde uyar`}
                </p>
              </article>
            </Panel>
          );
        })}
      </section>

      <Panel>
        <section
          className="rounded-card border-line bg-paper border p-6"
          aria-labelledby="alerts-title"
        >
          <p className="text-label text-accent">Kullanım uyarıları</p>
          <h2 id="alerts-title" className="display-sm mt-2">
            Açık uyarılar
          </h2>
          {overview.alerts.length ? (
            <ul className="mt-5 space-y-3">
              {overview.alerts.map((alert) => (
                <li key={alert.id} className="border-line border-t pt-3">
                  {`${LABELS[alert.metric] ?? alert.metric}, ${alert.threshold} sınırının ${alert.used} değerine ulaştı (${alert.kind === "hard_limit" ? "kesin sınır" : "uyarı sınırı"}).`}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body mt-4">Açık kullanım uyarısı yok.</p>
          )}
        </section>
      </Panel>
    </div>
  );
}
