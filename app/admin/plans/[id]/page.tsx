import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Package } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import {
  formatKurus,
  formatPlanPrice,
  kurusToInput,
  toDisplayQuantity,
} from "@/lib/billing/catalog";
import { requirePlatformSection } from "@/lib/platform/guard";
import { listPlanCatalog } from "@/lib/platform/repository";
import { entitlementMetrics } from "@/lib/platform/validation";

import { ActionForm } from "../../_components/ActionForm";
import { JustificationFields } from "../../_components/JustificationFields";
import {
  AdminHeader,
  Notice,
  SectionCard,
  fieldClass,
  formatDate,
  labelClass,
  td,
  th,
} from "../../_components/ui";
import {
  setPlanLimitsAction,
  setPlanPriceAction,
  updatePlanAction,
} from "../_actions";
import { PlanFields } from "../_components/PlanFields";
import { PlanPreview } from "../_components/PlanPreview";

export const metadata: Metadata = { title: "Plan" };
export const dynamic = "force-dynamic";

const unit = (metric: string) => (metric === "storage" ? " (GB)" : "");
const display = (metric: string, value: number | null | undefined) =>
  value === null || value === undefined
    ? ""
    : String(toDisplayQuantity(metric, value));

export default async function AdminPlanPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const { id } = await params;
  const { created } = await searchParams;
  await requirePlatformSection("plans", `/admin/plans/${id}`);
  const plan = (await listPlanCatalog()).find((item) => item.id === id);
  if (!plan) notFound();

  return (
    <>
      <AdminHeader
        icon={Package}
        eyebrow={
          <Link
            href="/admin/plans"
            className="focus-ring rounded underline-offset-4 hover:underline"
          >
            Planlar ve fiyatlar
          </Link>
        }
        title={plan.name}
        description={`Kısa ad ${plan.id} · ${plan.subscribers} abone`}
      >
        <span className="flex flex-wrap gap-2">
          {plan.visibility === "public" ? (
            <Badge tone="mint">Sitede yayında</Badge>
          ) : (
            <Badge tone="violet">Gizli plan</Badge>
          )}
          {!plan.active ? <Badge>Satışa kapalı</Badge> : null}
        </span>
      </AdminHeader>

      {created ? (
        <Notice tone="success">
          Plan oluşturuldu. Şimdi fiyatını ve limitlerini girin; ardından
          görünürlüğü “Sitede yayında” yapabilirsiniz.
        </Notice>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[1fr_20rem]">
        <div className="grid gap-5">
          <SectionCard
            index="01"
            title="Fiyat"
            aside={
              plan.price_since
                ? `${formatDate(plan.price_since)} tarihinden beri`
                : "Henüz fiyat yok"
            }
          >
            <p className="mb-4 text-sm text-body">
              Şu an{" "}
              <strong className="text-ink">
                {plan.monthly_kurus === null
                  ? "fiyat yok"
                  : `${formatPlanPrice(plan.monthly_kurus)} / ay`}
              </strong>
              {plan.annual_kurus !== null
                ? `, yıllık ${formatKurus(plan.annual_kurus)} + KDV`
                : ", yıllık seçenek kapalı"}
              . Yeni fiyat yalnız bundan sonra bu plana geçen müşterilere
              uygulanır.
              {plan.subscribers_on_old_price > 0
                ? ` ${plan.subscribers_on_old_price} müşteri eski fiyatında kalıyor.`
                : ""}
            </p>
            <ActionForm
              action={setPlanPriceAction}
              label="Plan fiyatı"
              submitLabel="Yeni fiyatı kaydet"
              pendingLabel="Kaydediliyor…"
            >
              <input type="hidden" name="planId" value={plan.id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="price-monthly" className={labelClass}>
                    Aylık fiyat (TL, KDV hariç)
                  </label>
                  <input
                    id="price-monthly"
                    name="monthly"
                    required
                    inputMode="decimal"
                    defaultValue={kurusToInput(plan.monthly_kurus)}
                    placeholder="1.500"
                    aria-describedby="price-monthly-hint"
                    className={fieldClass}
                  />
                  <p id="price-monthly-hint" className="mt-1 text-xs text-body">
                    0 yazarsanız plan “Ücretsiz” görünür.
                  </p>
                </div>
                <div>
                  <label htmlFor="price-annual" className={labelClass}>
                    Yıllık fiyat (TL, KDV hariç)
                  </label>
                  <input
                    id="price-annual"
                    name="annual"
                    inputMode="decimal"
                    defaultValue={kurusToInput(plan.annual_kurus)}
                    placeholder="Boş: yıllık seçenek yok"
                    className={fieldClass}
                  />
                </div>
              </div>
              <JustificationFields
                idPrefix="price"
                reasons={["POLICY_REVIEW", "CAMPAIGN", "SALES_AGREEMENT"]}
              />
            </ActionForm>
          </SectionCard>

          <SectionCard index="02" title="Plan bilgileri">
            <ActionForm
              action={updatePlanAction}
              label="Plan bilgileri"
              submitLabel="Bilgileri kaydet"
              pendingLabel="Kaydediliyor…"
            >
              <PlanFields idPrefix="plan" plan={plan} />
              <JustificationFields
                idPrefix="plan"
                reasons={[
                  "POLICY_REVIEW",
                  "SALES_AGREEMENT",
                  "CAMPAIGN",
                  "CUSTOMER_REQUEST",
                ]}
              />
            </ActionForm>
          </SectionCard>

          <SectionCard
            index="03"
            title="Limitler"
            aside={`${plan.subscribers} aboneye hemen uygulanır`}
          >
            <p className="mb-4 text-sm text-body">
              {plan.id === "manual_default"
                ? "İç planda her metrik için sert limit gerekir."
                : "Boş bırakılan limit sınırsızdır."}{" "}
              Uyarı limitinde müşteri uyarılır, sert limitte işlem durur;
              tolerans sert limitin üstünde kısa bir pay bırakır.
            </p>
            <ActionForm
              action={setPlanLimitsAction}
              label="Plan limitleri"
              submitLabel="Limitleri kaydet"
              pendingLabel="Kaydediliyor…"
            >
              <input type="hidden" name="planId" value={plan.id} />
              <div className="overflow-x-auto rounded-2xl border border-line">
                <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
                  <caption className="sr-only">Plan limitleri</caption>
                  <thead>
                    <tr>
                      <th scope="col" className={th}>
                        Limit
                      </th>
                      <th scope="col" className={th}>
                        Uyarı
                      </th>
                      <th scope="col" className={th}>
                        Sert
                      </th>
                      <th scope="col" className={th}>
                        Tolerans
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(entitlementMetrics).map(
                      ([metric, label]) => {
                        const limit = plan.limits[metric];
                        return (
                          <tr key={metric}>
                            <th scope="row" className={`${td} font-medium`}>
                              {label}
                              {unit(metric)}
                            </th>
                            {(["soft", "hard", "grace"] as const).map(
                              (prefix) => (
                                <td
                                  key={prefix}
                                  className="border-b border-line px-2 py-2"
                                >
                                  <input
                                    name={`${prefix}_${metric}`}
                                    required={
                                      plan.id === "manual_default" &&
                                      prefix === "hard"
                                    }
                                    inputMode="decimal"
                                    aria-label={`${label} ${prefix === "soft" ? "uyarı" : prefix === "hard" ? "sert" : "tolerans"} limiti`}
                                    placeholder={
                                      prefix === "grace"
                                        ? "0"
                                        : prefix === "hard" &&
                                            plan.id === "manual_default"
                                          ? "Zorunlu"
                                          : "Sınırsız"
                                    }
                                    defaultValue={display(
                                      metric,
                                      prefix === "soft"
                                        ? limit?.soft_limit
                                        : prefix === "hard"
                                          ? limit?.hard_limit
                                          : limit?.grace_amount || null,
                                    )}
                                    className={`${fieldClass} min-w-24`}
                                  />
                                </td>
                              ),
                            )}
                          </tr>
                        );
                      },
                    )}
                  </tbody>
                </table>
              </div>
              <JustificationFields
                idPrefix="limits"
                reasons={["POLICY_REVIEW", "CAMPAIGN", "INCIDENT"]}
              />
            </ActionForm>
          </SectionCard>
        </div>

        <aside
          aria-label="Önizleme"
          className="xl:sticky xl:top-6 xl:self-start"
        >
          <p className="mb-2 text-sm font-medium text-body">
            Sitede böyle görünür
          </p>
          <PlanPreview plan={plan} />
        </aside>
      </div>
    </>
  );
}
