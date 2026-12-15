import type { Metadata } from "next";
import { Building2, Globe, Search, Users } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/Badge";
import { requirePlatformSection } from "@/lib/platform/guard";
import { listOrganizations } from "@/lib/platform/repository";
import { billingWriters } from "@/lib/platform/roles";

import {
  AdminHeader,
  Avatar,
  DataTable,
  EmptyState,
  Meter,
  formatDate,
  formatDateTime,
  td,
  th,
} from "../_components/ui";
import { subscriptionLabels } from "../_components/labels";

import { NewCustomerForm } from "./NewCustomerForm";

export const metadata: Metadata = { title: "Müşteriler" };
export const dynamic = "force-dynamic";

export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const context = await requirePlatformSection("customers", "/admin/customers");
  const params = await searchParams;
  const query =
    typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const organizations = await listOrganizations(query || null);
  const busiest = Math.max(
    1,
    ...organizations.map((org) => org.conversations_30d),
  );
  const pendingPlans = organizations.filter(
    (org) => org.subscription_status === "pending",
  ).length;
  const needAttention = organizations.filter(
    (org) => org.limits_reached > 0,
  ).length;
  return (
    <>
      <AdminHeader
        icon={Building2}
        title="Müşteriler"
        description="Plan, kullanım ve sağlık durumu. Konuşma içeriği ve ziyaretçi bilgileri burada gösterilmez."
      />
      {billingWriters.includes(context.role) ? <NewCustomerForm /> : null}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <form
          role="search"
          className="w-full max-w-md"
          action="/admin/customers"
        >
          <label htmlFor="customer-search" className="sr-only">
            Müşteri ara
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-body"
            />
            <input
              id="customer-search"
              name="q"
              type="search"
              defaultValue={query}
              maxLength={80}
              placeholder="Ad veya kısa ad ile ara"
              className="focus-ring min-h-11 w-full rounded-full border border-edge bg-paper py-2 pr-24 pl-10 text-sm text-ink"
            />
            <button
              type="submit"
              className="focus-ring absolute top-1/2 right-1 min-h-9 -translate-y-1/2 rounded-full bg-ink px-4 text-sm font-medium text-paper"
            >
              Ara
            </button>
          </div>
        </form>
        <p className="flex flex-wrap gap-2 text-sm">
          <Badge>{organizations.length} müşteri</Badge>
          {pendingPlans ? (
            <Badge tone="amber">{pendingPlans} plan bekliyor</Badge>
          ) : null}
          {needAttention ? (
            <Badge tone="amber">{needAttention} limiti dolu</Badge>
          ) : null}
          {query ? (
            <Link
              href="/admin/customers"
              className="focus-ring inline-flex min-h-8 items-center rounded-full px-2 text-body underline underline-offset-4 hover:text-ink"
            >
              Aramayı temizle
            </Link>
          ) : null}
        </p>
      </div>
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
              <tr key={org.organization_id} className="hover:bg-mist/60">
                <td className={td}>
                  <span className="flex items-center gap-3">
                    <Avatar name={org.name} />
                    <span className="min-w-0">
                      <Link
                        href={`/admin/customers/${org.organization_id}`}
                        className="focus-ring rounded font-medium text-ink underline decoration-edge underline-offset-4 hover:decoration-ink"
                      >
                        {org.name}
                      </Link>
                      <span className="block text-xs text-body">
                        {org.slug} · {formatDate(org.created_at)}
                      </span>
                    </span>
                  </span>
                </td>
                <td className={td}>
                  <span className="font-medium">
                    {org.plan_name ?? org.plan_id ?? "—"}
                  </span>
                  <span className="block text-xs text-body">
                    {subscriptionLabels[org.subscription_status ?? ""] ??
                      "Abonelik yok"}
                  </span>
                </td>
                <td className={td}>
                  <span className="flex items-center gap-3 text-body">
                    <span className="inline-flex items-center gap-1.5">
                      <Globe aria-hidden="true" className="size-4" />
                      <span className="text-ink">{org.site_count}</span>
                      <span className="sr-only">site</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Users aria-hidden="true" className="size-4" />
                      <span className="text-ink">{org.member_count}</span>
                      <span className="sr-only">üye</span>
                    </span>
                  </span>
                </td>
                <td className={td}>
                  <span className="block w-32">
                    <span className="tabular-nums">
                      {org.conversations_30d}
                    </span>
                    <Meter
                      tone="plain"
                      value={org.conversations_30d}
                      max={busiest}
                      className="mt-1.5"
                    />
                  </span>
                </td>
                <td className={td}>{formatDateTime(org.last_activity_at)}</td>
                <td className={td}>
                  <span className="flex flex-wrap gap-1.5">
                    {org.subscription_status === "pending" ? (
                      <Badge tone="amber">Plan bekliyor</Badge>
                    ) : null}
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
                    {org.subscription_status !== "pending" &&
                    org.limits_reached +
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
