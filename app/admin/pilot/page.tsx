import type { Metadata } from "next";
import { FlaskConical } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/Badge";
import { requirePlatformSection } from "@/lib/platform/guard";
import { listPilotSites } from "@/lib/platform/repository";
import { pilotStatuses, type PilotStatus } from "@/lib/platform/validation";

import { setPilotStatusAction } from "../_actions";
import { ActionForm } from "../_components/ActionForm";
import { JustificationFields } from "../_components/JustificationFields";
import {
  AdminHeader,
  Meter,
  DataTable,
  EmptyState,
  fieldClass,
  formatDate,
  labelClass,
  td,
  th,
} from "../_components/ui";

export const metadata: Metadata = { title: "Pilot programı" };
export const dynamic = "force-dynamic";

const verticalLabels: Record<string, string> = {
  real_estate: "Gayrimenkul",
  health_beauty: "Sağlık ve güzellik",
  education: "Eğitim",
  professional_services: "Profesyonel hizmetler",
  software_b2b: "B2B yazılım",
  automotive: "Otomotiv",
  other: "Diğer",
};
const statusTone: Record<string, "mint" | "cyan" | "amber" | "neutral"> = {
  live: "mint",
  onboarding: "cyan",
  paused: "amber",
};

export default async function AdminPilotPage() {
  await requirePlatformSection("pilot", "/admin/pilot");
  const sites = await listPilotSites();
  const live = sites.filter((site) => site.status === "live").length;
  const realCustomers = sites.filter(
    (site) => site.evidence_kind === "real_customer",
  ).length;
  const paidIntent = sites.filter((site) => site.paid_intent > 0).length;
  return (
    <>
      <AdminHeader
        icon={FlaskConical}
        title="Pilot programı"
        description="Tüm müşterilerdeki pilot siteler. Ayrıntılı form metrikleri müşterinin kendi pilot kaydında tutulur."
      />
      <dl className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {(
          [
            ["Pilot site", sites.length, null],
            ["Gerçek müşteri", realCustomers, 10],
            ["Canlı", live, null],
            ["Ücretli devam niyeti", paidIntent, 4],
          ] as const
        ).map(([label, value, goal]) => (
          <div
            key={label}
            className="flex flex-col rounded-[1.375rem] border border-line bg-paper p-4 shadow-card sm:p-5"
          >
            <dt className="order-2 mt-2 text-sm font-medium text-ink">
              {label}
            </dt>
            <dd className="order-1 font-display text-[1.75rem] leading-none sm:text-[2rem] font-semibold tracking-tight text-ink tabular-nums">
              {value}
              {goal ? (
                <span className="ml-1 text-base font-medium text-body">
                  / {goal} hedef
                </span>
              ) : null}
            </dd>
            {goal ? (
              <dd className="order-3 mt-3">
                <Meter value={value} max={goal} />
              </dd>
            ) : null}
          </div>
        ))}
      </dl>
      {sites.length === 0 ? (
        <EmptyState title="Henüz pilot site yok">
          Pilot siteler müşteri hesabında kaydedildiğinde burada görünür.
        </EmptyState>
      ) : (
        <>
          <DataTable caption="Pilot siteler">
            <thead>
              <tr>
                <th scope="col" className={th}>
                  Site
                </th>
                <th scope="col" className={th}>
                  Sektör
                </th>
                <th scope="col" className={th}>
                  Durum
                </th>
                <th scope="col" className={th}>
                  Kurulum
                </th>
                <th scope="col" className={th}>
                  Açık sorun
                </th>
                <th scope="col" className={th}>
                  Görüşme
                </th>
                <th scope="col" className={th}>
                  Son haftalık inceleme
                </th>
              </tr>
            </thead>
            <tbody>
              {sites.map((site) => (
                <tr key={site.pilot_site_id}>
                  <th scope="row" className={`${td} font-medium`}>
                    {site.site_name}
                    <Link
                      href={`/admin/customers/${site.organization_id}`}
                      className="focus-ring block rounded text-xs font-normal text-body underline underline-offset-4"
                    >
                      {site.organization_name}
                    </Link>
                    {site.evidence_kind === "internal_test" ? (
                      <span className="text-xs font-normal text-body">
                        İç test
                      </span>
                    ) : null}
                  </th>
                  <td className={td}>
                    {verticalLabels[site.vertical] ?? site.vertical}
                  </td>
                  <td className={td}>
                    <Badge tone={statusTone[site.status] ?? "neutral"}>
                      {pilotStatuses[site.status as PilotStatus] ?? site.status}
                    </Badge>
                    {!site.participation_consent ? (
                      <span className="mt-1 block text-xs text-rose-ink">
                        Katılım onayı yok
                      </span>
                    ) : null}
                  </td>
                  <td className={td}>
                    {site.setup_minutes === null
                      ? "—"
                      : `${site.setup_minutes} dk`}
                    {!site.baseline_recorded ? (
                      <span className="block text-xs text-body">
                        Temel metrik yok
                      </span>
                    ) : null}
                  </td>
                  <td className={td}>
                    {site.open_issues}
                    {site.critical_issues > 0 ? (
                      <Badge tone="amber" className="ml-2">
                        {site.critical_issues} kritik
                      </Badge>
                    ) : null}
                  </td>
                  <td className={td}>
                    {site.interviews}
                    {site.paid_intent > 0 ? (
                      <span className="block text-xs text-mint-ink">
                        {site.paid_intent} ücretli devam
                      </span>
                    ) : null}
                  </td>
                  <td className={td}>{formatDate(site.last_review_week)}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>

          <section
            aria-labelledby="pilot-status"
            className="mt-8 max-w-3xl rounded-2xl border border-line bg-paper p-5"
          >
            <h2 id="pilot-status" className="text-base font-semibold text-ink">
              Pilot durumunu değiştir
            </h2>
            <div className="mt-4">
              <ActionForm
                action={setPilotStatusAction}
                label="Pilot durumunu değiştir"
                submitLabel="Durumu kaydet"
                pendingLabel="Kaydediliyor…"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="pilot-site" className={labelClass}>
                      Pilot site
                    </label>
                    <select
                      id="pilot-site"
                      name="pilotSiteId"
                      required
                      defaultValue=""
                      className={fieldClass}
                    >
                      <option value="" disabled>
                        Seçin
                      </option>
                      {sites.map((site) => (
                        <option
                          key={site.pilot_site_id}
                          value={site.pilot_site_id}
                        >
                          {site.organization_name} · {site.site_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pilot-status-value" className={labelClass}>
                      Yeni durum
                    </label>
                    <select
                      id="pilot-status-value"
                      name="status"
                      required
                      defaultValue=""
                      className={fieldClass}
                    >
                      <option value="" disabled>
                        Seçin
                      </option>
                      {Object.entries(pilotStatuses).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <JustificationFields
                  idPrefix="pilot"
                  reasons={[
                    "PILOT_PROGRAM",
                    "CUSTOMER_REQUEST",
                    "INCIDENT",
                    "WORK_COMPLETED",
                  ]}
                />
              </ActionForm>
            </div>
          </section>
        </>
      )}
    </>
  );
}
