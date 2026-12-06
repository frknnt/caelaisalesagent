import { Panel } from "@/components/ui/Panel";
import type { RevenueReport } from "@/lib/revenue/report";
import { submitManualOutcome } from "../actions";

const percent = (value: number | null) =>
  value === null
    ? "No data"
    : new Intl.NumberFormat("en", {
        style: "percent",
        maximumFractionDigits: 1,
      }).format(value);
const cycle = (value: number | null) =>
  value === null ? "No data" : `${Math.round(value / 86_400_000)} days`;
const money = (minor: number, currency: string) =>
  new Intl.NumberFormat("en", { style: "currency", currency }).format(
    minor / 100,
  );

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
    ["Qualified leads", report.qualifiedLeadCount],
    [
      "Qualified with CRM record",
      `${report.qualifiedWithCrmCount} of ${report.qualifiedLeadCount}`,
    ],
    ["Win rate", percent(report.winRate)],
    ["No-show rate", percent(report.noShowRate)],
    ["Sales cycle", cycle(report.averageSalesCycleMs)],
  ] as const;
  return (
    <div className="space-y-6">
      <header>
        <p className="text-label text-accent">Revenue intelligence</p>
        <h1 className="display-md mt-2 font-normal">CRM outcome and revenue</h1>
        <p className="text-body mt-3 max-w-2xl">
          Follow qualified leads through won, lost and no-show outcomes.
          Currency totals stay separate and missing CRM sync is never shown as
          zero.
        </p>
      </header>
      <form
        className="border-line bg-paper flex flex-wrap items-end gap-3 rounded-card border p-4"
        aria-label="Revenue report filters"
      >
        <label>
          <span className="text-label block">Month</span>
          <input
            className="focus-ring border-line mt-2 min-h-11 rounded-lg border px-3"
            name="month"
            type="month"
            defaultValue={month}
          />
        </label>
        <label>
          <span className="text-label block">Timezone</span>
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
          Update report
        </button>
      </form>
      {report.missingSiteCount > 0 ? (
        <div
          role="status"
          className="rounded-card border border-amber-300 bg-amber-50 p-4 text-sm"
        >
          <strong>CRM data missing.</strong> {report.missingSiteCount} site
          {report.missingSiteCount === 1 ? " has" : "s have"} no successful sync
          in this view. Metrics below are partial, not zero.
        </div>
      ) : null}
      {report.unhealthySources.length > 0 ? (
        <div
          role="status"
          className="rounded-card border border-amber-300 bg-amber-50 p-4 text-sm"
        >
          <strong>CRM sync needs attention.</strong>{" "}
          {report.unhealthySources.length} source
          {report.unhealthySources.length === 1 ? " is" : "s are"} stale or
          failing (
          {[
            ...new Set(report.unhealthySources.map((item) => item.status)),
          ].join(", ")}
          ). Revenue from these sources may be missing.
        </div>
      ) : null}
      <section
        aria-label="Revenue summary"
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
            <p className="text-label text-accent">Won revenue</p>
            <h2 id="revenue-title" className="display-sm mt-2">
              Totals by currency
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
                  ? "No won revenue in this period."
                  : "Revenue has not been synced yet."}
              </p>
            )}
          </section>
        </Panel>
        <Panel>
          <section
            className="rounded-card border-line bg-paper border p-6"
            aria-labelledby="outcomes-title"
          >
            <p className="text-label text-accent">Outcomes</p>
            <h2 id="outcomes-title" className="display-sm mt-2">
              Sales disposition
            </h2>
            <dl className="mt-5 grid grid-cols-3 gap-3">
              <div>
                <dt className="text-caption">Won</dt>
                <dd className="display-sm">{report.wonCount}</dd>
              </div>
              <div>
                <dt className="text-caption">Lost</dt>
                <dd className="display-sm">{report.lostCount}</dd>
              </div>
              <div>
                <dt className="text-caption">No-show</dt>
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
          <p className="text-label text-accent">Manual fallback</p>
          <h2 id="manual-title" className="display-sm mt-2">
            Record a verified sales outcome
          </h2>
          <p className="text-body mt-2">
            Ordinary manual entries do not overwrite CRM data. Owner/admin
            override is explicit and remains in the conflict audit ledger.
          </p>
          {report.attributions.length ? (
            <form
              action={submitManualOutcome}
              className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-5"
            >
              <label>
                <span className="text-label block">Opportunity</span>
                <select
                  className="focus-ring border-line mt-2 min-h-11 w-full rounded-lg border bg-white px-3"
                  name="opportunityId"
                >
                  {report.attributions.map((item) => (
                    <option key={item.opportunityId} value={item.opportunityId}>
                      {item.opportunityId.slice(0, 8)} ·{" "}
                      {item.outcome ?? "open"}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="text-label block">Outcome</span>
                <select
                  className="focus-ring border-line mt-2 min-h-11 w-full rounded-lg border bg-white px-3"
                  name="outcome"
                >
                  <option value="won">Won</option>
                  <option value="lost">Lost</option>
                  <option value="no_show">No-show</option>
                  <option value="open">Open</option>
                </select>
              </label>
              <label>
                <span className="text-label block">Revenue minor units</span>
                <input
                  className="focus-ring border-line mt-2 min-h-11 w-full rounded-lg border px-3"
                  name="revenueMinor"
                  type="number"
                  min="0"
                  step="1"
                />
              </label>
              <label>
                <span className="text-label block">Currency</span>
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
                  <input name="override" type="checkbox" /> Explicit owner/admin
                  override
                </label>
                <button
                  className="focus-ring min-h-11 rounded-full bg-black px-5 text-sm font-semibold text-white"
                  type="submit"
                >
                  Record outcome
                </button>
              </div>
            </form>
          ) : (
            <p className="text-body mt-5">
              No opportunity exists yet. Sync a CRM record before using manual
              fallback.
            </p>
          )}
        </section>
      </Panel>
    </div>
  );
}
