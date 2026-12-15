import type { Metadata } from "next";
import Link from "next/link";
import { EyeOff, Package, Plus, Star, Tags, UsersRound } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { formatPlanPrice, formatKurus } from "@/lib/billing/catalog";
import { requirePlatformSection } from "@/lib/platform/guard";
import { listPlanCatalog } from "@/lib/platform/repository";

import { AdminHeader, EmptyState, StatTile } from "../_components/ui";

export const metadata: Metadata = { title: "Planlar ve fiyatlar" };
export const dynamic = "force-dynamic";

export default async function AdminPlansPage() {
  await requirePlatformSection("plans", "/admin/plans");
  const plans = await listPlanCatalog();
  const published = plans.filter(
    (plan) => plan.active && plan.visibility === "public",
  );
  const hidden = plans.filter((plan) => plan.visibility === "hidden");
  const unpriced = plans.filter((plan) => plan.monthly_kurus === null);
  const subscribers = plans.reduce(
    (sum, plan) => sum + Number(plan.subscribers),
    0,
  );

  return (
    <>
      <AdminHeader
        icon={Package}
        title="Planlar ve fiyatlar"
        description="Sitede ve müşteri panelinde görünen paketler. Fiyatlar TL ve KDV hariçtir; fiyat değişince mevcut müşteriler eski fiyatlarında kalır."
      >
        <Link
          href="/admin/plans/new"
          className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-full bg-night px-5 text-sm font-medium text-white"
        >
          <Plus aria-hidden="true" className="size-4" />
          Yeni plan
        </Link>
      </AdminHeader>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile
          icon={Package}
          label="Sitede yayında"
          value={published.length}
        />
        <StatTile
          icon={EyeOff}
          tone="violet"
          label="Gizli / özel"
          value={hidden.length}
        />
        <StatTile
          icon={Tags}
          tone={unpriced.length ? "amber" : "mint"}
          label="Fiyatı olmayan"
          value={unpriced.length}
        />
        <StatTile
          icon={UsersRound}
          tone="cyan"
          label="Abone"
          value={subscribers}
        />
      </div>

      {plans.length === 0 ? (
        <EmptyState title="Henüz plan yok">
          İlk planı “Yeni plan” ile ekleyin.
        </EmptyState>
      ) : (
        <ul
          className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
          aria-label="Planlar"
        >
          {plans.map((plan) => (
            <li key={plan.id}>
              <Link
                href={`/admin/plans/${plan.id}`}
                className="focus-ring group flex h-full flex-col rounded-[1.625rem] border border-line bg-paper p-5 transition hover:border-edge hover:shadow-card"
              >
                <span className="flex flex-wrap items-center gap-2">
                  {plan.visibility === "public" ? (
                    <Badge tone="mint">Sitede</Badge>
                  ) : (
                    <Badge tone="violet">Gizli</Badge>
                  )}
                  {!plan.active ? <Badge>Satışa kapalı</Badge> : null}
                  {plan.recommended ? (
                    <Badge tone="amber">
                      <Star aria-hidden="true" className="mr-1 inline size-3" />
                      Önerilen
                    </Badge>
                  ) : null}
                </span>
                <span className="mt-3 font-display text-xl font-semibold text-ink">
                  {plan.name}
                </span>
                <span className="font-mono text-xs text-body">{plan.id}</span>
                <span className="mt-4 text-2xl font-semibold tracking-tight text-ink">
                  {plan.monthly_kurus === null ? (
                    <span className="text-base font-medium text-amber-ink">
                      Fiyat girilmedi
                    </span>
                  ) : (
                    <>
                      {formatPlanPrice(plan.monthly_kurus)}
                      {plan.monthly_kurus > 0 ? (
                        <span className="text-sm font-normal text-body">
                          {" "}
                          / ay
                        </span>
                      ) : null}
                    </>
                  )}
                </span>
                {plan.annual_kurus !== null ? (
                  <span className="text-sm text-body">
                    Yıllık {formatKurus(plan.annual_kurus)} + KDV
                  </span>
                ) : null}
                <span className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-4 text-sm text-body">
                  <span>{plan.subscribers} abone</span>
                  {plan.subscribers_on_old_price > 0 ? (
                    <span className="text-amber-ink">
                      {plan.subscribers_on_old_price} eski fiyatta
                    </span>
                  ) : null}
                  <span>{plan.features.length} özellik</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
