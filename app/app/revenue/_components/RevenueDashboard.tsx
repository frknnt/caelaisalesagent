import { Panel } from "@/components/ui/Panel";
import type { RevenueReport } from "@/lib/revenue/report";
import { submitManualOutcome } from "../actions";

const percent = (value: number | null) =>
  value === null
    ? "Veri yok"
    : new Intl.NumberFormat("tr-TR", {
        style: "percent",
        maximumFractionDigits: 1,
      }).format(value);
const cycle = (value: number | null) =>
  value === null ? "Veri yok" : `${Math.round(value / 86_400_000)} gün`;
const money = (minor: number, currency: string) =>
  new Intl.NumberFormat("tr-TR", { style: "currency", currency }).format(
    minor / 100,
  );

const syncStatusLabels: Record<string, string> = {
  never_synced: "hiç eşitlenmedi",
  syncing: "eşitleniyor",
  synced: "eşitlendi",
  stale: "güncel değil",
  error: "hatalı",
};

const outcomeLabels: Record<string, string> = {
  won: "Kazanıldı",
  lost: "Kaybedildi",
  no_show: "Katılmadı",
  open: "Açık",
};

export function RevenueDashboard({
  report,
  month,
  timezone,
}: {
  report: RevenueReport;
  month: string;
  timezone: string;
}) {
  const metrics = [
    ["Nitelikli müşteriler", report.qualifiedLeadCount],
    [
      "CRM kaydı olan nitelikli müşteriler",
      `${report.qualifiedLeadCount} müşterinin ${report.qualifiedWithCrmCount} tanesi`,
    ],
    ["Kazanma oranı", percent(report.winRate)],
    ["Katılmama oranı", percent(report.noShowRate)],
    ["Satış döngüsü", cycle(report.averageSalesCycleMs)],
  ] as const;
  return (
    <div className="space-y-6">
      <header>
        <p className="text-label text-accent">Gelir zekâsı</p>
        <h1 className="display-md mt-2 font-normal">CRM sonucu ve gelir</h1>
        <p className="text-body mt-3 max-w-2xl">
          Nitelikli müşterileri kazanıldı, kaybedildi ve katılmadı sonuçları
          boyunca izleyin. Para birimi toplamları ayrı tutulur; eksik CRM
          eşitlemesi hiçbir zaman sıfır olarak gösterilmez.
        </p>
      </header>
      <form
        className="border-line bg-paper flex flex-wrap items-end gap-3 rounded-card border p-4"
        aria-label="Gelir raporu filtreleri"
      >
        <label>
          <span className="text-label block">Ay</span>
          <input
            className="focus-ring border-line mt-2 min-h-11 rounded-lg border px-3"
            name="month"
            type="month"
            defaultValue={month}
          />
        </label>
        <label>
          <span className="text-label block">Saat dilimi</span>
          <select
            className="focus-ring border-line mt-2 min-h-11 rounded-lg border bg-white px-3"
            name="timezone"
            defaultValue={timezone}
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
      {report.missingSiteCount > 0 ? (
        <div
          role="status"
          className="rounded-card border border-amber-300 bg-amber-50 p-4 text-sm"
        >
          <strong>CRM verisi eksik.</strong> Bu görünümde{" "}
          {report.missingSiteCount} site için başarılı eşitleme yok. Aşağıdaki
          metrikler kısmi; sıfır değil.
        </div>
      ) : null}
      {report.unhealthySources.length > 0 ? (
        <div
          role="status"
          className="rounded-card border border-amber-300 bg-amber-50 p-4 text-sm"
        >
          <strong>CRM eşitlemesi ilgilenmenizi gerektiriyor.</strong>{" "}
          {report.unhealthySources.length} kaynak güncel değil veya hata veriyor
          (
          {[...new Set(report.unhealthySources.map((item) => item.status))]
            .map((status) => syncStatusLabels[status] ?? status)
            .join(", ")}
          ). Bu kaynaklardan gelen gelir eksik olabilir.
        </div>
      ) : null}
      <section
        aria-label="Gelir özeti"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"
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
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel>
          <section
            className="rounded-card border-line bg-paper border p-6"
            aria-labelledby="revenue-title"
          >
            <p className="text-label text-accent">Kazanılan gelir</p>
            <h2 id="revenue-title" className="display-sm mt-2">
              Para birimine göre toplamlar
            </h2>
            {report.revenueByCurrency.length ? (
              <ul className="mt-5 space-y-3">
                {report.revenueByCurrency.map(([currency, minor]) => (
                  <li
                    key={currency}
                    className="border-line flex justify-between border-t pt-3"
                  >
                    <span>{currency}</span>
                    <strong className="tabular-nums">
                      {money(minor, currency)}
                    </strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body mt-5">
                {report.hasRevenueData
                  ? "Bu dönemde kazanılan gelir yok."
                  : "Gelir henüz eşitlenmedi."}
              </p>
            )}
          </section>
        </Panel>
        <Panel>
          <section
            className="rounded-card border-line bg-paper border p-6"
            aria-labelledby="outcomes-title"
          >
            <p className="text-label text-accent">Sonuçlar</p>
            <h2 id="outcomes-title" className="display-sm mt-2">
              Satış sonuçları
            </h2>
            <dl className="mt-5 grid grid-cols-3 gap-3">
              <div>
                <dt className="text-caption">Kazanıldı</dt>
                <dd className="display-sm">{report.wonCount}</dd>
              </div>
              <div>
                <dt className="text-caption">Kaybedildi</dt>
                <dd className="display-sm">{report.lostCount}</dd>
              </div>
              <div>
                <dt className="text-caption">Katılmadı</dt>
                <dd className="display-sm">{report.noShowCount}</dd>
              </div>
            </dl>
          </section>
        </Panel>
      </div>
      <Panel>
        <section
          className="rounded-card border-line bg-paper border p-6"
          aria-labelledby="manual-title"
        >
          <p className="text-label text-accent">Manuel yedek yöntem</p>
          <h2 id="manual-title" className="display-sm mt-2">
            Doğrulanmış satış sonucunu kaydet
          </h2>
          <p className="text-body mt-2">
            Normal manuel girişler CRM verisinin üzerine yazmaz. Sahip/yönetici
            geçersiz kılması açıkça belirtilir ve çakışma denetim kaydında
            kalır.
          </p>
          {report.attributions.length ? (
            <form
              action={submitManualOutcome}
              className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-5"
            >
              <label>
                <span className="text-label block">Fırsat</span>
                <select
                  className="focus-ring border-line mt-2 min-h-11 w-full rounded-lg border bg-white px-3"
                  name="opportunityId"
                >
                  {report.attributions.map((item) => (
                    <option key={item.opportunityId} value={item.opportunityId}>
                      {item.opportunityId.slice(0, 8)} ·{" "}
                      {outcomeLabels[item.outcome ?? "open"] ??
                        item.outcome ??
                        "Açık"}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="text-label block">Sonuç</span>
                <select
                  className="focus-ring border-line mt-2 min-h-11 w-full rounded-lg border bg-white px-3"
                  name="outcome"
                >
                  <option value="won">Kazanıldı</option>
                  <option value="lost">Kaybedildi</option>
                  <option value="no_show">Katılmadı</option>
                  <option value="open">Açık</option>
                </select>
              </label>
              <label>
                <span className="text-label block">Gelir alt birimi</span>
                <input
                  className="focus-ring border-line mt-2 min-h-11 w-full rounded-lg border px-3"
                  name="revenueMinor"
                  type="number"
                  min="0"
                  step="1"
                />
              </label>
              <label>
                <span className="text-label block">Para birimi</span>
                <input
                  className="focus-ring border-line mt-2 min-h-11 w-full rounded-lg border px-3 uppercase"
                  name="currency"
                  defaultValue="TRY"
                  maxLength={3}
                  pattern="[A-Z]{3}"
                />
              </label>
              <div className="flex flex-col justify-end gap-2">
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input name="override" type="checkbox" /> Açık sahip/yönetici
                  geçersiz kılması
                </label>
                <button
                  className="focus-ring min-h-11 rounded-full bg-black px-5 text-sm font-semibold text-white"
                  type="submit"
                >
                  Sonucu kaydet
                </button>
              </div>
            </form>
          ) : (
            <p className="text-body mt-5">
              Henüz fırsat yok. Manuel yedek yöntemi kullanmadan önce bir CRM
              kaydını eşitleyin.
            </p>
          )}
        </section>
      </Panel>
    </div>
  );
}
