import { kurusToInput, toDisplayQuantity } from "@/lib/billing/catalog";
import type { AdminAddon } from "@/lib/platform/repository";

import { fieldClass, labelClass } from "../../_components/ui";

const metricOptions = [
  ["credits", "Yanıt kredisi (dönem)"],
  ["message", "Mesaj (dönem)"],
  ["ingestion", "Bilgi işleme (dönem)"],
  ["storage", "Depolama (GB)"],
  ["seat", "Kullanıcı"],
  ["site", "Site"],
  ["agent", "Asistan"],
  ["connector", "Bağlantı"],
] as const;

export function AddonFields({
  idPrefix,
  addon,
}: {
  idPrefix: string;
  addon?: AdminAddon;
}) {
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={id("title")} className={labelClass}>
            Ad
          </label>
          <input
            id={id("title")}
            name="title"
            required
            minLength={2}
            maxLength={80}
            defaultValue={addon?.title ?? ""}
            className={fieldClass}
          />
        </div>
        {addon ? (
          <input type="hidden" name="key" value={addon.key} />
        ) : (
          <div>
            <label htmlFor={id("key")} className={labelClass}>
              Kısa ad
            </label>
            <input
              id={id("key")}
              name="key"
              required
              pattern="[a-z][a-z0-9_]{1,39}"
              maxLength={40}
              placeholder="messages_5k"
              className={fieldClass}
            />
          </div>
        )}
      </div>
      <div>
        <label htmlFor={id("detail")} className={labelClass}>
          Açıklama
        </label>
        <input
          id={id("detail")}
          name="detail"
          maxLength={200}
          defaultValue={addon?.detail ?? ""}
          className={fieldClass}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <div>
          <label htmlFor={id("metric")} className={labelClass}>
            Artırdığı limit
          </label>
          <select
            id={id("metric")}
            name="metric"
            defaultValue={addon?.metric ?? "message"}
            className={fieldClass}
          >
            {metricOptions.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={id("quantity")} className={labelClass}>
            Miktar
          </label>
          <input
            id={id("quantity")}
            name="quantity"
            required
            inputMode="decimal"
            defaultValue={
              addon
                ? String(toDisplayQuantity(addon.metric, addon.quantity))
                : ""
            }
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor={id("price")} className={labelClass}>
            Fiyat (TL, KDV hariç)
          </label>
          <input
            id={id("price")}
            name="price"
            required
            inputMode="decimal"
            defaultValue={addon ? kurusToInput(addon.price_kurus) : ""}
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor={id("sortOrder")} className={labelClass}>
            Sıra
          </label>
          <input
            id={id("sortOrder")}
            name="sortOrder"
            type="number"
            min={0}
            max={10000}
            defaultValue={addon?.sort_order ?? 100}
            className={fieldClass}
          />
        </div>
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm text-ink">
        <input
          type="checkbox"
          name="active"
          defaultChecked={addon?.active ?? false}
          className="focus-ring size-5 rounded accent-cael"
        />
        Müşteriler satın alabilsin
      </label>
    </div>
  );
}
