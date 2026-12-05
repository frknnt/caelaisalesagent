import Link from "next/link";

import { Panel } from "@/components/ui/Panel";
import type { BillingOverview, BillingUsage } from "@/lib/billing/types";

const LABELS: Record<string, string> = {
  agent: "Agents",
  site: "Sites",
  message: "Messages",
  ingestion: "Ingestion jobs",
  storage: "Storage",
  seat: "Seats",
  connector: "Connectors",
};

function amount(item: BillingUsage, value: number) {
  if (item.metric !== "storage")
    return new Intl.NumberFormat("en").format(value);
  return new Intl.NumberFormat("en", {
    style: "unit",
    unit: "megabyte",
    maximumFractionDigits: 1,
  }).format(value / 1_048_576);
}

export function BillingDashboard({ overview }: { overview: BillingOverview }) {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-label text-accent">Plan and usage</p>
          <h1 className="display-md mt-2 font-normal">Billing controls</h1>
          <p className="text-body mt-3 max-w-2xl">
            Every metered action is checked before it runs. Usage remains
            authoritative even when invoicing is handled outside Cael.
          </p>
        </div>
        <Link className="focus-ring text-link min-h-11" href="/app">
          Back to workspace
        </Link>
      </header>

      <Panel>
        <section
          className="rounded-card border-line bg-paper border p-6"
          aria-labelledby="subscription-title"
        >
          <p className="text-label text-accent">Current subscription</p>
          <h2 id="subscription-title" className="display-sm mt-2">
            {overview.planName}
          </h2>
          <dl className="mt-5 grid gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-label">Status</dt>
              <dd className="mt-1 capitalize">{overview.status}</dd>
            </div>
            <div>
              <dt className="text-label">Billing mode</dt>
              <dd className="mt-1">
                {overview.billingMode === "manual_invoice"
                  ? "Manual invoice"
                  : "Billing provider"}
              </dd>
            </div>
            <div>
              <dt className="text-label">Ledger entries</dt>
              <dd className="mt-1 tabular-nums">{overview.ledgerEntries}</dd>
            </div>
          </dl>
          {overview.billingMode === "manual_invoice" ? (
            <p className="text-caption border-line mt-5 border-t pt-4">
              Checkout and portal are intentionally unavailable in manual
              invoice mode. Payment status is confirmed by an authorized billing
              operator; Cael never guesses it.
            </p>
          ) : null}
        </section>
      </Panel>

      <section
        aria-label="Usage by entitlement"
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
                    {ceiling === null ? "No hard limit" : amount(item, ceiling)}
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
                    ? "No soft alert threshold"
                    : `Alert at ${amount(item, item.softLimit)}`}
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
          <p className="text-label text-accent">Usage alerts</p>
          <h2 id="alerts-title" className="display-sm mt-2">
            Open alerts
          </h2>
          {overview.alerts.length ? (
            <ul className="mt-5 space-y-3">
              {overview.alerts.map((alert) => (
                <li key={alert.id} className="border-line border-t pt-3">
                  {`${LABELS[alert.metric] ?? alert.metric} reached ${alert.used} of ${alert.threshold} (${alert.kind === "hard_limit" ? "hard limit" : "soft limit"}).`}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body mt-4">No open usage alerts.</p>
          )}
        </section>
      </Panel>
    </div>
  );
}
