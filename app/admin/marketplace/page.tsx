import type { Metadata } from "next";
import { LayoutTemplate } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { requirePlatformSection } from "@/lib/platform/guard";
import { listMarketplaceQueue } from "@/lib/platform/repository";

import { reviewTemplateAction } from "../_actions";
import { ActionForm } from "../_components/ActionForm";
import { JustificationFields } from "../_components/JustificationFields";
import {
  AdminHeader,
  EmptyState,
  fieldClass,
  formatDateTime,
  labelClass,
} from "../_components/ui";

export const metadata: Metadata = { title: "Şablon onayı" };
export const dynamic = "force-dynamic";

const reviewLabels: Record<string, string> = {
  pending: "Onay bekliyor",
  approved: "Onaylandı",
  rejected: "Reddedildi",
  blocked: "Engellendi",
  not_required: "Onay gerekmiyor",
};

export default async function AdminMarketplacePage() {
  await requirePlatformSection("marketplace", "/admin/marketplace");
  const versions = await listMarketplaceQueue();
  const pending = versions.filter((item) => item.review_status === "pending");
  const reviewed = versions.filter((item) => item.review_status !== "pending");
  return (
    <>
      <AdminHeader
        icon={LayoutTemplate}
        title="Şablon onayı"
        description="Herkese açık akış şablonları güvenlik taramasından geçtikten sonra burada onaylanır. Üyesi olduğunuz müşterinin şablonunu onaylayamazsınız."
      />
      <h2 className="mb-3 text-lg font-semibold text-ink">
        Onay bekleyenler ({pending.length})
      </h2>
      {pending.length === 0 ? (
        <EmptyState title="Onay bekleyen şablon yok" />
      ) : (
        <ul className="grid gap-5">
          {pending.map((item) => (
            <li
              key={item.version_id}
              className="rounded-2xl border border-line bg-paper p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-ink">
                    {item.template_name}{" "}
                    <span className="font-normal text-body">
                      v{item.version}
                    </span>
                  </h3>
                  <p className="text-sm text-body">
                    {item.author_organization}
                    {item.partner_name ? ` · ${item.partner_name}` : ""} ·{" "}
                    {formatDateTime(item.created_at)}
                  </p>
                  {item.description ? (
                    <p className="mt-2 text-sm text-ink">{item.description}</p>
                  ) : null}
                </div>
                {item.scan_status === "passed" ? (
                  <Badge tone="mint">Tarama temiz</Badge>
                ) : (
                  <Badge tone="amber">
                    {item.finding_count} tarama bulgusu
                  </Badge>
                )}
              </div>
              <details className="mt-3">
                <summary className="focus-ring cursor-pointer rounded text-sm font-medium text-ink">
                  Şablon içeriğini göster
                </summary>
                <pre className="mt-2 max-h-80 overflow-auto rounded-xl bg-mist p-3 text-xs text-ink">
                  {JSON.stringify(item.definition, null, 2)}
                </pre>
              </details>
              <div className="mt-4">
                <ActionForm
                  action={reviewTemplateAction}
                  label={`${item.template_name} sürüm ${item.version} kararı`}
                  submitLabel="Kararı kaydet"
                  pendingLabel="Kaydediliyor…"
                >
                  <input
                    type="hidden"
                    name="versionId"
                    value={item.version_id}
                  />
                  <div className="max-w-xs">
                    <label
                      htmlFor={`decision-${item.version_id}`}
                      className={labelClass}
                    >
                      Karar
                    </label>
                    <select
                      id={`decision-${item.version_id}`}
                      name="decision"
                      required
                      defaultValue=""
                      className={fieldClass}
                    >
                      <option value="" disabled>
                        Seçin
                      </option>
                      <option value="approved">Onayla ve yayınla</option>
                      <option value="rejected">Reddet</option>
                    </select>
                  </div>
                  <JustificationFields
                    idPrefix={`review-${item.version_id}`}
                    reasons={[
                      "POLICY_REVIEW",
                      "ABUSE_PREVENTION",
                      "WORK_COMPLETED",
                    ]}
                  />
                  <p className="text-xs text-body">
                    Gerekçe, şablon sahibine inceleme notu olarak gösterilir.
                  </p>
                </ActionForm>
              </div>
            </li>
          ))}
        </ul>
      )}
      <h2 className="mt-10 mb-3 text-lg font-semibold text-ink">Son 30 gün</h2>
      {reviewed.length === 0 ? (
        <EmptyState title="Son 30 günde karar verilmiş şablon yok" />
      ) : (
        <ul className="grid gap-2">
          {reviewed.map((item) => (
            <li
              key={item.version_id}
              className="rounded-xl border border-line bg-paper px-4 py-3 text-sm"
            >
              <span className="font-medium text-ink">
                {item.template_name} v{item.version}
              </span>{" "}
              <span className="text-body">
                · {item.author_organization} ·{" "}
                {reviewLabels[item.review_status] ?? item.review_status} ·{" "}
                {formatDateTime(item.reviewed_at)}
              </span>
              {item.review_note ? (
                <span className="block text-ink">{item.review_note}</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
