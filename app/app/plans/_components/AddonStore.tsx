"use client";

import { AlertTriangle, Plus, X } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";

import { SubmitButton } from "@/components/forms/SubmitButton";
import {
  formatKurus,
  quantityLabel,
  type CatalogAddon,
} from "@/lib/billing/catalog";
import { cn } from "@/lib/cn";

import { purchaseAddonAction, type AddonPurchaseResult } from "../actions";

export type OwnedAddon = {
  id: string;
  title: string;
  metric: string;
  quantity: number;
  priceKurus: number;
  status: "active" | "pending" | "rejected";
  periodEnd: string;
};

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const STOCK_METRICS = new Set([
  "agent",
  "site",
  "seat",
  "connector",
  "storage",
]);
const WARNING_DAYS = 5;

const statusLabels: Record<OwnedAddon["status"], string> = {
  active: "Açık",
  pending: "Cael onayı bekliyor",
  rejected: "Reddedildi",
};

/**
 * Panel add-on section. Owners and admins buy for the current billing period
 * after confirming the shown price; everyone else sees the list read-only.
 */
export function AddonStore({
  addons,
  owned,
  canBuy,
  periodEnd,
  now,
}: {
  addons: CatalogAddon[];
  owned: OwnedAddon[];
  canBuy: boolean;
  periodEnd: string;
  /** Server time, so the expiry warning does not depend on the device clock. */
  now: string;
}) {
  const [selected, setSelected] = useState<CatalogAddon | null>(null);
  const end = dateFormat.format(new Date(periodEnd));
  const daysLeft = Math.ceil(
    (new Date(periodEnd).getTime() - new Date(now).getTime()) / 86_400_000,
  );
  const expiring = owned.filter(
    (addon) => addon.status === "active" && STOCK_METRICS.has(addon.metric),
  );

  return (
    <section aria-labelledby="addons-title" className="mt-10">
      <h2
        id="addons-title"
        className="text-[1.0625rem] font-semibold tracking-tight"
      >
        Ek paketler
      </h2>
      <p className="text-body mt-1 text-sm">
        Plan limitini aşınca, planı değiştirmeden ek alın. Ek paket yalnız bu
        faturalama döneminde ({end} tarihine kadar) geçerlidir ve dönem
        faturanıza eklenir. Fiyatlara KDV dahil değildir.
      </p>

      {expiring.length && daysLeft <= WARNING_DAYS && daysLeft >= 0 ? (
        <p
          role="status"
          className="bg-amber-soft text-amber-ink mt-4 flex gap-2 rounded-2xl px-4 py-3 text-sm"
        >
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0"
          />
          Ek kullanıcı, site veya bağlantı paketleriniz {daysLeft} gün içinde
          bitiyor. Mevcut kayıtlarınız silinmez; dönem bitince yalnız yenilerini
          ekleyemezsiniz.
        </p>
      ) : null}

      {owned.length ? (
        <div className="border-line bg-paper mt-4 rounded-[1.5rem] border px-6 py-4">
          <h3 className="text-sm font-semibold">Bu dönem aldıklarınız</h3>
          <ul className="divide-line mt-2 divide-y">
            {owned.map((addon) => (
              <li
                key={addon.id}
                className="flex flex-wrap items-baseline justify-between gap-3 py-2.5 text-sm"
              >
                <span>
                  <span className="font-medium">{addon.title}</span>
                  <span className="text-body">
                    {" "}
                    · {quantityLabel(addon.metric, addon.quantity)}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-body">
                    {formatKurus(addon.priceKurus)} + KDV
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      addon.status === "active" && "bg-mint-soft text-mint-ink",
                      addon.status === "pending" &&
                        "bg-amber-soft text-amber-ink",
                      addon.status === "rejected" && "bg-fog text-body",
                    )}
                  >
                    {statusLabels[addon.status]}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {addons.length === 0 ? (
        <p className="text-body mt-4 text-sm">Şu an satışta ek paket yok.</p>
      ) : (
        <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {addons.map((addon) => (
            <li
              key={addon.key}
              className="border-line bg-paper flex items-start justify-between gap-4 rounded-[1.5rem] border p-5"
            >
              <span className="min-w-0">
                <span className="block font-semibold">{addon.title}</span>
                <span className="text-body block text-sm">
                  {quantityLabel(addon.metric, addon.quantity)}
                  {addon.detail ? ` · ${addon.detail}` : ""}
                </span>
                <span className="mt-2 block text-sm font-semibold">
                  {formatKurus(addon.priceKurus)} + KDV
                </span>
              </span>
              {canBuy ? (
                <button
                  type="button"
                  onClick={() => setSelected(addon)}
                  aria-label={`${addon.title} ekle`}
                  className="focus-ring bg-ink inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-white"
                >
                  <Plus aria-hidden="true" className="size-4" />
                  Ekle
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {!canBuy && addons.length ? (
        <p className="text-body mt-3 text-sm">
          Ek paketi hesap sahibi veya yöneticiler açabilir.
        </p>
      ) : null}

      {selected ? (
        <ConfirmDialog
          key={selected.key}
          addon={selected}
          end={end}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </section>
  );
}

function ConfirmDialog({
  addon,
  end,
  onClose,
}: {
  addon: CatalogAddon;
  end: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, action] = useActionState<AddonPurchaseResult, FormData>(
    purchaseAddonAction,
    null,
  );

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="addon-confirm-title"
      onClose={onClose}
      className="bg-paper text-ink m-auto w-[min(32rem,calc(100vw-2rem))] rounded-[1.5rem] p-0 shadow-card backdrop:bg-night/50"
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <h2
            id="addon-confirm-title"
            className="font-display text-xl font-semibold"
          >
            {state?.ok
              ? state.status === "active"
                ? `${addon.title} eklendi`
                : "Talebiniz Cael onayında"
              : `${addon.title} eklensin mi?`}
          </h2>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label="Kapat"
            className="focus-ring text-body grid size-11 shrink-0 place-items-center rounded-full hover:bg-mist"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>

        {state?.ok ? (
          <>
            <p role="status" className="text-body mt-3 text-sm">
              {state.message}
            </p>
            <button
              type="button"
              onClick={() => ref.current?.close()}
              className="focus-ring bg-ink mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full px-5 text-sm font-semibold text-white"
            >
              Kapat
            </button>
          </>
        ) : (
          <form action={action} className="mt-4 grid gap-4">
            <input type="hidden" name="addonKey" value={addon.key} />
            <input
              type="hidden"
              name="confirmedPriceKurus"
              value={addon.priceKurus}
            />
            <dl className="bg-mist grid gap-2 rounded-2xl p-4 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-body">Paket</dt>
                <dd className="text-right font-medium">
                  {quantityLabel(addon.metric, addon.quantity)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-body">Fiyat</dt>
                <dd className="text-right font-semibold">
                  {formatKurus(addon.priceKurus)} + KDV
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-body">Geçerlilik</dt>
                <dd className="text-right">Bu dönem, {end} tarihine kadar</dd>
              </div>
            </dl>
            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                name="confirmed"
                required
                className="focus-ring mt-0.5 size-5 shrink-0 rounded accent-cael"
              />
              <span>
                {formatKurus(addon.priceKurus)} + KDV tutarın bu dönemin
                faturasına eklenmesini onaylıyorum.
              </span>
            </label>
            {state && !state.ok ? (
              <p role="alert" className="text-rose-ink text-sm">
                {state.message}
              </p>
            ) : null}
            <SubmitButton
              label="Onayla ve ekle"
              pendingLabel="Ekleniyor…"
              className="w-full"
            />
          </form>
        )}
      </div>
    </dialog>
  );
}
