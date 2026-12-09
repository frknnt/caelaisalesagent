import Link from "next/link";
import type { ReactNode } from "react";

import { Panel } from "@/components/ui/Panel";
import type { AnalyticsReport } from "@/lib/analytics/report";

const percent = (value: number) =>
  new Intl.NumberFormat("tr-TR", {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(value);
const duration = (value: number | null) =>
  value === null
    ? "Henüz işlem yok"
    : value < 60000
      ? `${Math.round(value / 1000)} sn`
      : `${Math.round(value / 60000)} dk`;

const eventLabels: Record<string, string> = {
  view: "Görüntüleme",
  open: "Açılış",
  message: "Mesaj",
  field: "Alan",
  form: "Form",
  result: "Sonuç",
  lead: "Potansiyel müşteri",
  route: "Yönlendirme",
  booking: "Randevu",
  handoff: "İnsan devri",
};

const surfaceLabels: Record<string, string> = {
  chat: "Sohbet",
  inline: "Satır içi",
  modal: "Pencere",
  standalone: "Bağımsız sayfa",
  page: "Sayfa",
};

export function AnalyticsDashboard({
  report,
  month,
  timezone,
  stats,
}: {
  report: AnalyticsReport;
  month: string;
  timezone: string;
  /** Conversation counters for the same month, rendered under the filters. */
  stats?: ReactNode;
}) {
  const metrics = [
    ["Ham olaylar", report.rawEventCount],
    ["Oturumlar", report.sessionCount],
    ["Nitelikli oranı", percent(report.qualifiedRate)],
    ["İlk satış aksiyonuna kadar geçen süre", duration(report.speedToLeadMs)],
  ] as const;
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-label text-accent">Dönüşüm analizleri</p>
          <h1 className="display-md mt-2 font-normal">
            Müşteri yolculuğu raporu
          </h1>
          <p className="text-body mt-3 max-w-2xl">
            Aynı oturumu sayfa görüntülemesinden satış aksiyonuna kadar izleyin.
            Toplamlar, görünen ham olay kayıtlarından doğrudan hesaplanır.
          </p>
        </div>
        <Link
          className="focus-ring text-link inline-flex min-h-11 items-center"
          href={`/app/analytics/export?month=${encodeURIComponent(month)}&timezone=${encodeURIComponent(timezone)}`}
        >
          CSV olarak dışa aktar
        </Link>
      </header>
      <form
        className="border-line bg-paper flex flex-wrap items-end gap-3 rounded-card border p-4"
        aria-label="Rapor filtreleri"
      >
        <label>
          <span className="text-label block">Ay</span>
          <input
            name="month"
            type="month"
            defaultValue={month}
            className="focus-ring border-line mt-2 min-h-11 rounded-lg border px-3"
          />
        </label>
        <label>
          <span className="text-label block">Saat dilimi</span>
          <select
            name="timezone"
            defaultValue={timezone}
            className="focus-ring border-line mt-2 min-h-11 rounded-lg border bg-white px-3"
          >
            <option>Europe/Istanbul</option>
            <option>UTC</option>
            <option>America/New_York</option>
            <option>Europe/London</option>
          </select>
        </label>
        <button
          className="focus-ring min-h-11 rounded-full bg-black px-5 text-sm font-semibold text-white"
          type="submit"
        >
          Raporu güncelle
        </button>
      </form>
      {stats}
      <section
        aria-label="Aylık özet"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {metrics.map(([label, value]) => (
          <Panel key={label}>
            <div className="rounded-card border-line bg-paper border p-5">
              <p className="text-label">{label}</p>
              <p className="display-sm mt-3 tabular-nums">{value}</p>
            </div>
          </Panel>
        ))}
      </section>
      <div className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
        <Panel>
          <section
            className="rounded-card border-line bg-paper border p-6"
            aria-labelledby="funnel-title"
          >
            <p className="text-label text-accent">Huni</p>
            <h2 id="funnel-title" className="display-sm mt-2">
              Adıma göre benzersiz oturumlar
            </h2>
            {report.rawEventCount ? (
              <ol className="mt-6 space-y-3">
                {report.funnel.map((step, index) => (
                  <li
                    key={step.type}
                    className="grid grid-cols-[1fr_auto] items-center gap-4"
                  >
                    <div>
                      <div className="flex justify-between text-sm">
                        <span>
                          {index + 1}. {eventLabels[step.type] ?? step.type}
                        </span>
                        <span className="tabular-nums">{step.count}</span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/5">
                        <div
                          className="h-full rounded-full bg-black"
                          style={{
                            width: `${report.sessionCount ? Math.max(2, (step.count / report.sessionCount) * 100) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-body mt-5">Bu tarih aralığında olay yok.</p>
            )}
          </section>
        </Panel>
        <Panel>
          <section
            className="rounded-card border-line bg-paper border p-6"
            aria-labelledby="drop-title"
          >
            <p className="text-label text-accent">Sorular</p>
            <h2 id="drop-title" className="display-sm mt-2">
              Ayrılma noktaları
            </h2>
            {report.questionDropOff.length ? (
              <ul className="mt-5 space-y-3">
                {report.questionDropOff.map((item) => (
                  <li key={item.fieldKey} className="border-line border-t pt-3">
                    <div className="flex justify-between gap-4">
                      <span className="font-medium">{item.fieldKey}</span>
                      <span>{percent(item.dropOffRate)}</span>
                    </div>
                    <p className="text-caption mt-1">
                      {item.viewed} görüntülemenin {item.completed} tanesi
                      tamamlandı
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body mt-5">Henüz soru olayı yok.</p>
            )}
          </section>
        </Panel>
      </div>
      <Panel>
        <section
          className="rounded-card border-line bg-paper border p-6"
          aria-labelledby="journey-title"
        >
          <p className="text-label text-accent">İlişkilendirme</p>
          <h2 id="journey-title" className="display-sm mt-2">
            Oturum yolculukları
          </h2>
          {report.journeys.length ? (
            <ul className="mt-5 space-y-4">
              {report.journeys.slice(0, 20).map((journey) => (
                <li
                  key={journey.sessionId}
                  className="border-line rounded-card border p-4"
                >
                  <p className="text-caption font-mono">
                    Oturum {journey.sessionId.slice(0, 8)}
                  </p>
                  <ol className="mt-3 flex flex-wrap gap-2">
                    {journey.events.map((event) => (
                      <li
                        key={event.id}
                        className="rounded-full bg-black/5 px-3 py-1 text-sm"
                      >
                        {eventLabels[event.type] ?? event.type} ·{" "}
                        {surfaceLabels[event.surface] ?? event.surface}
                        {event.campaign ? ` · ${event.campaign}` : ""}
                      </li>
                    ))}
                  </ol>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body mt-5">
              Bu ay ve saat dilimiyle eşleşen müşteri yolculuğu yok.
            </p>
          )}
        </section>
      </Panel>
    </div>
  );
}
