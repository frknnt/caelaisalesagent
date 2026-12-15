import type { Metadata } from "next";
import Link from "next/link";
import { Clock, PackagePlus, Receipt, ShieldCheck } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { formatKurus, quantityLabel } from "@/lib/billing/catalog";
import { requirePlatformSection } from "@/lib/platform/guard";
import { listAddonPurchases, loadAddons } from "@/lib/platform/repository";

import { ActionForm } from "../_components/ActionForm";
import { JustificationFields } from "../_components/JustificationFields";
import {
  AdminHeader,
  EmptyState,
  SectionCard,
  StatTile,
  fieldClass,
  formatDate,
  formatDateTime,
  labelClass,
} from "../_components/ui";
import {
  decideAddonAction,
  invoiceAddonAction,
  saveAddonAction,
  setAddonCapAction,
} from "../plans/_actions";
import { AddonFields } from "./_components/AddonFields";

export const metadata: Metadata = { title: "Ek paketler" };
export const dynamic = "force-dynamic";

export default async function AdminAddonsPage() {
  await requirePlatformSection("addons", "/admin/addons");
  const [{ monthlyCap, addons }, purchases] = await Promise.all([
    loadAddons(),
    listAddonPurchases(),
  ]);
  const pending = purchases.filter((purchase) => purchase.status === "pending");
  const toInvoice = purchases.filter(
    (purchase) => purchase.status === "active",
  );
  const openTotal = toInvoice.reduce(
    (sum, purchase) => sum + Number(purchase.price_kurus),
    0,
  );

  return (
    <>
      <AdminHeader
        icon={PackagePlus}
        title="Ek paketler"
        description="Müşterinin bir dönemlik limit artırımı. Sahip veya yönetici fiyatı onaylayıp anında açar; aylık üst sınırı aşan alımlar Cael onayını bekler."
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile
          icon={PackagePlus}
          label="Satışta"
          value={addons.filter((addon) => addon.active).length}
          hint={`${addons.length} tanımdan`}
        />
        <StatTile
          icon={Clock}
          tone={pending.length ? "amber" : "mint"}
          label="Onay bekleyen"
          value={pending.length}
        />
        <StatTile
          icon={Receipt}
          tone="violet"
          label="Faturalanacak"
          value={toInvoice.length}
          hint={`${formatKurus(openTotal)} + KDV`}
        />
        <StatTile
          icon={ShieldCheck}
          tone="cyan"
          label="Aylık anlık sınır"
          value={monthlyCap}
          hint="müşteri başına"
        />
      </div>

      <div className="grid gap-5">
        <SectionCard
          index="01"
          title="Onay bekleyenler"
          aside={`${pending.length} alım`}
        >
          {pending.length === 0 ? (
            <EmptyState title="Onay bekleyen alım yok" />
          ) : (
            <ul className="grid gap-3">
              {pending.map((purchase) => (
                <li
                  key={purchase.purchase_id}
                  className="rounded-2xl border border-line p-4"
                >
                  <PurchaseSummary purchase={purchase} />
                  <ActionForm
                    action={decideAddonAction}
                    label={`${purchase.organization_name} ek paket kararı`}
                    submitLabel="Kararı kaydet"
                    pendingLabel="Kaydediliyor…"
                    className="mt-4"
                  >
                    <input
                      type="hidden"
                      name="purchaseId"
                      value={purchase.purchase_id}
                    />
                    <fieldset className="flex flex-wrap gap-4 text-sm">
                      <legend className={labelClass}>Karar</legend>
                      <label className="flex min-h-11 items-center gap-2">
                        <input
                          type="radio"
                          name="decision"
                          value="approve"
                          required
                          className="size-4 accent-cael"
                        />
                        Onayla, limiti aç
                      </label>
                      <label className="flex min-h-11 items-center gap-2">
                        <input
                          type="radio"
                          name="decision"
                          value="reject"
                          className="size-4 accent-cael"
                        />
                        Reddet
                      </label>
                    </fieldset>
                    <JustificationFields
                      idPrefix={`decide-${purchase.purchase_id}`}
                      reasons={[
                        "CUSTOMER_REQUEST",
                        "ABUSE_PREVENTION",
                        "POLICY_REVIEW",
                      ]}
                    />
                  </ActionForm>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          index="02"
          title="Faturalanacaklar"
          aside={`${toInvoice.length} alım · ${formatKurus(openTotal)} + KDV`}
        >
          {toInvoice.length === 0 ? (
            <EmptyState title="Faturalanacak alım yok" />
          ) : (
            <ul className="grid gap-3">
              {toInvoice.map((purchase) => (
                <li
                  key={purchase.purchase_id}
                  className="rounded-2xl border border-line p-4"
                >
                  <PurchaseSummary purchase={purchase} />
                  <details className="mt-3">
                    <summary className="focus-ring inline-flex min-h-11 cursor-pointer items-center rounded-lg text-sm font-medium text-cael-ink">
                      Faturalandı olarak işaretle
                    </summary>
                    <ActionForm
                      action={invoiceAddonAction}
                      label={`${purchase.organization_name} faturalandı`}
                      submitLabel="Faturalandı"
                      pendingLabel="Kaydediliyor…"
                      className="mt-3"
                    >
                      <input
                        type="hidden"
                        name="purchaseId"
                        value={purchase.purchase_id}
                      />
                      <JustificationFields
                        idPrefix={`invoice-${purchase.purchase_id}`}
                        reasons={["WORK_COMPLETED"]}
                      />
                    </ActionForm>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          index="03"
          title="Paket tanımları"
          aside="Fiyat değişikliği yeni alımlara uygulanır"
        >
          <div className="grid gap-3">
            {addons.map((addon) => (
              <details
                key={addon.key}
                className="group rounded-2xl border border-line"
              >
                <summary className="focus-ring flex min-h-14 cursor-pointer flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
                  <span>
                    <span className="font-medium text-ink">{addon.title}</span>
                    <span className="ml-2 text-sm text-body">
                      {quantityLabel(addon.metric, addon.quantity)}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="font-medium text-ink">
                      {addon.price_kurus
                        ? `${formatKurus(addon.price_kurus)} + KDV`
                        : "Fiyat yok"}
                    </span>
                    {addon.active ? (
                      <Badge tone="mint">Satışta</Badge>
                    ) : (
                      <Badge>Kapalı</Badge>
                    )}
                  </span>
                </summary>
                <div className="border-t border-line p-4">
                  <ActionForm
                    action={saveAddonAction}
                    label={`${addon.title} düzenle`}
                    submitLabel="Kaydet"
                    pendingLabel="Kaydediliyor…"
                  >
                    <AddonFields
                      idPrefix={`addon-${addon.key}`}
                      addon={addon}
                    />
                    <JustificationFields
                      idPrefix={`addon-${addon.key}`}
                      reasons={["POLICY_REVIEW", "CAMPAIGN"]}
                    />
                  </ActionForm>
                </div>
              </details>
            ))}
            <details className="rounded-2xl border border-dashed border-edge">
              <summary className="focus-ring flex min-h-14 cursor-pointer items-center rounded-2xl px-4 text-sm font-medium text-cael-ink">
                Yeni ek paket tanımla
              </summary>
              <div className="border-t border-line p-4">
                <ActionForm
                  action={saveAddonAction}
                  label="Yeni ek paket"
                  submitLabel="Ek paketi oluştur"
                  pendingLabel="Oluşturuluyor…"
                >
                  <AddonFields idPrefix="addon-new" />
                  <JustificationFields
                    idPrefix="addon-new"
                    reasons={["POLICY_REVIEW", "CAMPAIGN"]}
                  />
                </ActionForm>
              </div>
            </details>
          </div>
        </SectionCard>

        <SectionCard index="04" title="Aylık anlık alım sınırı">
          <p className="mb-4 text-sm text-body">
            Bir müşteri bir faturalama döneminde bu kadar ek paketi anında
            açabilir. Fazlası yukarıdaki onay listesine düşer. 0 yaparsanız her
            alım onay bekler.
          </p>
          <ActionForm
            action={setAddonCapAction}
            label="Aylık anlık alım sınırı"
            submitLabel="Sınırı kaydet"
            pendingLabel="Kaydediliyor…"
          >
            <div className="max-w-40">
              <label htmlFor="addon-cap" className={labelClass}>
                Dönem başına
              </label>
              <input
                id="addon-cap"
                name="cap"
                type="number"
                min={0}
                max={100}
                required
                defaultValue={monthlyCap}
                className={fieldClass}
              />
            </div>
            <JustificationFields
              idPrefix="addon-cap"
              reasons={["ABUSE_PREVENTION", "POLICY_REVIEW"]}
            />
          </ActionForm>
        </SectionCard>
      </div>
    </>
  );
}

function PurchaseSummary({
  purchase,
}: {
  purchase: Awaited<ReturnType<typeof listAddonPurchases>>[number];
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <Link
          href={`/admin/customers/${purchase.organization_id}`}
          className="focus-ring rounded font-medium text-ink underline-offset-4 hover:underline"
        >
          {purchase.organization_name}
        </Link>
        <p className="text-sm text-body">
          {purchase.title} ·{" "}
          {quantityLabel(purchase.metric, Number(purchase.quantity))}
        </p>
        <p className="text-xs text-body">
          {formatDateTime(purchase.created_at)} · dönem{" "}
          {formatDate(purchase.period_start)} –{" "}
          {formatDate(purchase.period_end)}
        </p>
      </div>
      <span className="text-right">
        <span className="block font-semibold text-ink">
          {formatKurus(Number(purchase.price_kurus))} + KDV
        </span>
        {purchase.status === "pending" ? (
          <Badge tone="amber">Onay bekliyor</Badge>
        ) : (
          <Badge tone="mint">Açık</Badge>
        )}
      </span>
    </div>
  );
}
