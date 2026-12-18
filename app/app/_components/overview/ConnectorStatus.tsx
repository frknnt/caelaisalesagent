import Link from "next/link";
import { connectorHealth } from "@/lib/connectors/health";
import { createClient } from "@/lib/supabase/server";

async function loadStatus(organizationId: string) {
  const client = await createClient();
  const now = Date.now();
  // Count inside Postgres, including jobs beyond the API row limit. Keep
  // the stale threshold aligned with claim_connector_jobs.
  const { data, error, count } = await client
    .from("connector_configs")
    .select(
      "kind,enabled,token_expires_at,failed:connector_jobs(count),waiting:connector_jobs(count),processing:connector_jobs(count),stale:connector_jobs(count)",
      { count: "exact" },
    )
    .eq("organization_id", organizationId)
    .eq("failed.status", "dead_letter")
    .in("waiting.status", ["pending", "retry_wait"])
    .eq("processing.status", "processing")
    .eq("stale.status", "processing")
    .lt("stale.locked_at", new Date(now - 300_000).toISOString());
  if (error || count !== data.length) return null;
  return connectorHealth(data, now);
}

export async function ConnectorStatus({
  organizationId,
}: {
  organizationId: string;
}) {
  const rows = await loadStatus(organizationId);
  return (
    <section
      aria-label="Bağlantı durumu"
      className="border-line bg-paper mt-4 rounded-3xl border p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Bağlantı durumu</h2>
        <Link
          className="focus-ring text-sm font-medium underline underline-offset-4"
          href="/app/connections"
        >
          Bağlantıları gör
        </Link>
      </div>
      {rows ? (
        <dl className="mt-3 grid gap-3 sm:grid-cols-3">
          {rows.map((row) => (
            <div key={row.label}>
              <dt className="text-body text-sm">{row.label}</dt>
              <dd
                className={
                  row.warning ? "text-rose-ink font-semibold" : "font-medium"
                }
              >
                {row.detail}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p role="status">Bağlantı durumu alınamadı.</p>
      )}
    </section>
  );
}
