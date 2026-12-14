import type { Metadata } from "next";
import Link from "next/link";

import { Badge } from "@/components/ui/Badge";
import { requirePlatformSection } from "@/lib/platform/guard";
import { listOrganizations } from "@/lib/platform/repository";

import {
  AdminHeader,
  DataTable,
  EmptyState,
  Notice,
  fieldClass,
  formatDate,
  formatDateTime,
  td,
  th,
} from "./_components/ui";

export const metadata: Metadata = { title: "Müşteriler" };
export const dynamic = "force-dynamic";

const statusLabels: Record<string, string> = {
  active: "Aktif",
  grace: "Ek süre",
  paused: "Duraklatıldı",
  cancelled: "İptal",
};

export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; denied?: string }>;
}) {
  await requirePlatformSection("customers");
  const params = await searchParams;
  const query =
    typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const organizations = await listOrganizations(query || null);
  return (
    <>
      <AdminHeader
        title="Müşteriler"
        description="Plan, kullanım ve sağlık durumu. Konuşma içeriği ve ziyaretçi bilgileri burada gösterilmez."
      >
        <form
          role="search"
          className="flex w-full max-w-sm gap-2"
          action="/admin"
        >
          <label htmlFor="customer-search" className="sr-only">
            Müşteri ara
          </label>
          <input
            id="customer-search"
            name="q"
            type="search"
            defaultValue={query}
            maxLength={80}
            placeholder="Ad veya kısa ad"
            className={fieldClass}
          />
          <button
            type="submit"
            className="focus-ring min-h-11 rounded-xl bg-ink px-4 text-sm font-medium text-paper"
          >
            Ara
          </button>
        </form>
      </AdminHeader>
      {params.denied ? (
        <Notice tone="error">Rolünüz o bölümü açamaz.</Notice>
      ) : null}
      {organizations.length === 0 ? (
        <EmptyState
          title={query ? "Aramayla eşleşen müşteri yok" : "Henüz müşteri yok"}
        >
          {query ? "Farklı bir ad deneyin." : null}
        </EmptyState>
      ) : (
        <DataTable caption="Müşteri listesi">
          <thead>
            <tr>
              <th scope="col" className={th}>
                Müşteri
              </th>
              <th scope="col" className={th}>
                Plan
              </th>
              <th scope="col" className={th}>
                Site / üye
              </th>
              <th scope="col" className={th}>
                Konuşma (30 gün)
              </th>
              <th scope="col" className={th}>
                Son etkinlik
              </th>
              <th scope="col" className={th}>
                Durum
              </th>
            </tr>
          </thead>
          <tbody>
            {organizations.map((org) => (
              <tr key={org.organization_id}>
                <td className={td}>
                  <Link
                    href={`/admin/customers/${org.organization_id}`}
                    className="focus-ring rounded font-medium text-ink underline decoration-edge underline-offset-4 hover:decoration-ink"
                  >
                    {org.name}
                  </Link>
                  <span className="block text-xs text-body">
                    {org.slug} · {formatDate(org.created_at)}
                  </span>
                </td>
                <td className={td}>
                  {org.plan_name ?? org.plan_id ?? "—"}
                  <span className="block text-xs text-body">
                    {statusLabels[org.subscription_status ?? ""] ??
                      "Abonelik yok"}
                  </span>
                </td>
                <td className={td}>
                  {org.site_count} / {org.member_count}
                </td>
                <td className={td}>{org.conversations_30d}</td>
                <td className={td}>{formatDateTime(org.last_activity_at)}</td>
                <td className={td}>
                  <span className="flex flex-wrap gap-1.5">
                    {org.limits_reached > 0 ? (
                      <Badge tone="amber">
                        {org.limits_reached} limit dolu
                      </Badge>
                    ) : null}
                    {org.active_overrides > 0 ? (
                      <Badge tone="violet">
                        {org.active_overrides} özel limit
                      </Badge>
                    ) : null}
                    {org.active_support_grants > 0 ? (
                      <Badge tone="cyan">Destek erişimi açık</Badge>
                    ) : null}
                    {org.limits_reached +
                      org.active_overrides +
                      org.active_support_grants ===
                    0 ? (
                      <Badge tone="mint">Normal</Badge>
                    ) : null}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </>
  );
}
