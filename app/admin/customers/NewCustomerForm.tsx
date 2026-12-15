import { ActionForm } from "../_components/ActionForm";
import { JustificationFields } from "../_components/JustificationFields";
import { Panel, fieldClass, labelClass } from "../_components/ui";
import { createCustomerAction } from "../_actions";

/**
 * Opens a customer workspace and invites its owner. The plan stays pending
 * until staff assign it on the customer page: until then the agent does not
 * answer live on the customer's site.
 */
export function NewCustomerForm() {
  return (
    <details className="group mb-5 rounded-[1.625rem] border border-line bg-paper">
      <summary className="focus-ring flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-[1.625rem] px-5 font-medium text-ink sm:px-6">
        Yeni müşteri aç
        <span
          aria-hidden="true"
          className="text-xl leading-none text-body group-open:rotate-45"
        >
          +
        </span>
      </summary>
      <Panel
        title="Yeni müşteri"
        description="Çalışma alanı açılır ve sahibine davet e-postası gider. Plan siz atayana kadar bekler; o sürede panel ve önizleme açıktır, temsilci sitede canlı yanıt vermez."
        className="rounded-t-none border-0 border-t"
      >
        <ActionForm
          action={createCustomerAction}
          label="Yeni müşteri aç"
          submitLabel="Müşteriyi aç ve davet gönder"
          pendingLabel="Açılıyor…"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="customer-name" className={labelClass}>
                Müşteri adı
              </label>
              <input
                id="customer-name"
                name="name"
                required
                minLength={2}
                maxLength={120}
                autoComplete="organization"
                className={fieldClass}
              />
            </div>
            <div>
              <label htmlFor="customer-slug" className={labelClass}>
                Kısa ad
              </label>
              <input
                id="customer-slug"
                name="slug"
                required
                maxLength={60}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                placeholder="acme-ltd"
                aria-describedby="customer-slug-hint"
                className={fieldClass}
              />
              <p id="customer-slug-hint" className="mt-1 text-xs text-body">
                Küçük harf, rakam ve tire.
              </p>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="customer-owner" className={labelClass}>
                Sahibin e-postası
              </label>
              <input
                id="customer-owner"
                name="ownerEmail"
                type="email"
                required
                maxLength={254}
                autoComplete="off"
                className={fieldClass}
              />
            </div>
          </div>
          <JustificationFields
            idPrefix="customer"
            reasons={["SALES_AGREEMENT", "PILOT_PROGRAM", "CUSTOMER_REQUEST"]}
          />
        </ActionForm>
      </Panel>
    </details>
  );
}
