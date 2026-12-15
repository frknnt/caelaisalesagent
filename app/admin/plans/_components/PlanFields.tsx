import { MAX_FEATURES } from "@/lib/platform/validation";
import type { AdminPlan } from "@/lib/platform/repository";

import { fieldClass, labelClass } from "../../_components/ui";

/** Plan text and visibility. New plans also choose their short id. */
export function PlanFields({
  idPrefix,
  plan,
}: {
  idPrefix: string;
  plan?: AdminPlan;
}) {
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={id("name")} className={labelClass}>
            Plan adı
          </label>
          <input
            id={id("name")}
            name="name"
            required
            minLength={2}
            maxLength={80}
            defaultValue={plan?.name ?? ""}
            className={fieldClass}
          />
        </div>
        {plan ? (
          <input type="hidden" name="planId" value={plan.id} />
        ) : (
          <div>
            <label htmlFor={id("planId")} className={labelClass}>
              Kısa ad
            </label>
            <input
              id={id("planId")}
              name="planId"
              required
              pattern="[a-z][a-z0-9_\-]{1,39}"
              maxLength={40}
              placeholder="team"
              aria-describedby={id("planId-hint")}
              className={fieldClass}
            />
            <p id={id("planId-hint")} className="mt-1 text-xs text-body">
              Değiştirilemez. Küçük harf, rakam, - ve _.
            </p>
          </div>
        )}
      </div>
      <div>
        <label htmlFor={id("audience")} className={labelClass}>
          Kimin için
        </label>
        <input
          id={id("audience")}
          name="audience"
          maxLength={120}
          defaultValue={plan?.audience ?? ""}
          placeholder="Tek markalı bir satış ekibi"
          className={fieldClass}
        />
      </div>
      <div>
        <label htmlFor={id("description")} className={labelClass}>
          Kısa açıklama
        </label>
        <textarea
          id={id("description")}
          name="description"
          rows={2}
          maxLength={300}
          defaultValue={plan?.description ?? ""}
          className={fieldClass}
        />
      </div>
      <div>
        <label htmlFor={id("features")} className={labelClass}>
          Özellikler
        </label>
        <textarea
          id={id("features")}
          name="features"
          rows={5}
          defaultValue={(plan?.features ?? []).join("\n")}
          aria-describedby={id("features-hint")}
          placeholder={"Ortak gelen kutusu\nCRM ve takvim bağlantıları"}
          className={fieldClass}
        />
        <p id={id("features-hint")} className="mt-1 text-xs text-body">
          Her satıra bir özellik, en fazla {MAX_FEATURES}.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <div>
          <label htmlFor={id("visibility")} className={labelClass}>
            Görünürlük
          </label>
          <select
            id={id("visibility")}
            name="visibility"
            defaultValue={plan?.visibility ?? "hidden"}
            className={fieldClass}
          >
            <option value="public">Sitede yayında</option>
            <option value="hidden">Gizli (özel paket)</option>
          </select>
        </div>
        <div>
          <label htmlFor={id("active")} className={labelClass}>
            Satış
          </label>
          <select
            id={id("active")}
            name="active"
            defaultValue={plan && !plan.active ? "off" : "on"}
            className={fieldClass}
          >
            <option value="on">Atanabilir</option>
            <option value="off">Kapalı</option>
          </select>
        </div>
        <div>
          <label htmlFor={id("trialDays")} className={labelClass}>
            Deneme (gün)
          </label>
          <input
            id={id("trialDays")}
            name="trialDays"
            type="number"
            min={1}
            max={90}
            inputMode="numeric"
            defaultValue={plan?.trial_days ?? ""}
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
            inputMode="numeric"
            defaultValue={plan?.sort_order ?? 100}
            className={fieldClass}
          />
        </div>
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm text-ink">
        <input
          type="checkbox"
          name="recommended"
          defaultChecked={plan?.recommended ?? false}
          className="focus-ring size-5 rounded accent-cael"
        />
        Önerilen plan olarak öne çıkar (yalnız yayındaki bir plan)
      </label>
    </div>
  );
}
