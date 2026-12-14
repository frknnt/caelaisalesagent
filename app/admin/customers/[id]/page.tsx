import type { Metadata } from "next";
import {
  ChevronRight,
  Globe,
  MessagesSquare,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Badge } from "@/components/ui/Badge";
import { requirePlatformSection } from "@/lib/platform/guard";
import {
  listActionLog,
  loadOrganizationDetail,
} from "@/lib/platform/repository";
import { billingWriters } from "@/lib/platform/roles";
import {
  entitlementMetrics,
  type EntitlementMetric,
} from "@/lib/platform/validation";

import {
  changePlanAction,
  revokeOverrideAction,
  setOverrideAction,
} from "../../_actions";
import { ActionForm } from "../../_components/ActionForm";
import { JustificationFields } from "../../_components/JustificationFields";
import { actionLabels, subscriptionLabels } from "../../_components/labels";
import {
  Avatar,
  DataTable,
  EmptyState,
  Panel,
  fieldClass,
  formatDate,
  formatDateTime,
  formatNumber,
  labelClass,
  Meter,
  StatTile,
  td,
  th,
} from "../../_components/ui";

export const metadata: Metadata = { title: "Müşteri" };
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const roleLabels: Record<string, string> = {
  owner: "Sahip",
  admin: "Yönetici",
  editor: "Editör",
  sales: "Satış",
  viewer: "İzleyici",
};
const supportReasons: Record<string, string> = {
  incident: "Olay",
  configuration_help: "Kurulum yardımı",
  data_request: "Veri talebi",
  billing_question: "Fatura sorusu",
};
const metricLabel = (metric: string) =>
  entitlementMetrics[metric as EntitlementMetric] ?? metric;

export default async function AdminCustomerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const context = await requirePlatformSection(
    "customers",
    `/admin/customers/${id}`,
  );
  if (!UUID.test(id)) notFound();
  const [detail, actions] = await Promise.all([
    loadOrganizationDetail(id),
    listActionLog(id),
  ]);
  if (!detail) notFound();
  const canWrite = billingWriters.includes(context.role);
  const sub = detail.subscription;
  const memberTotal = Object.values(detail.members).reduce((a, b) => a + b, 0);
  const conversations30d = detail.sites.reduce(
    (sum, site) => sum + site.conversations_30d,
    0,
  );
  const fullLimits = detail.usage.filter(
    (row) => row.hard_limit !== null && row.used >= row.hard_limit,
  ).length;
  return (
    <>
      <nav aria-label="Konum" className="mb-5 text-sm">
        <ol className="flex flex-wrap items-center gap-1.5 text-body">
          <li>
            <Link
              href="/admin/customers"
              className="focus-ring rounded underline underline-offset-4 hover:text-ink"
            >
              Müşteriler
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="size-3.5" />
          </li>
          <li aria-current="page" className="text-ink">
            {detail.organization.name}
          </li>
        </ol>
      </nav>
      <header className="flex flex-wrap items-center gap-4 pb-7">
        <Avatar name={detail.organization.name} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[1.75rem] leading-tight font-semibold tracking-tight text-ink sm:text-[2rem]">
            {detail.organization.name}
          </h1>
          <p className="mt-1 text-body">
            {detail.organization.slug} ·{" "}
            {formatDate(detail.organization.created_at)} tarihinde açıldı
          </p>
        </div>
        <p className="flex flex-wrap gap-2">
          <Badge tone="cyan">
            {sub?.plan_name ?? sub?.plan_id ?? "Plan yok"}
          </Badge>
          <Badge tone={sub?.status === "active" ? "mint" : "amber"}>
            {subscriptionLabels[sub?.status ?? ""] ?? "Abonelik yok"}
          </Badge>
          {fullLimits ? (
            <Badge tone="amber">{fullLimits} limit dolu</Badge>
          ) : null}
        </p>
      </header>

      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile
          icon={Globe}
          label="Site"
          value={detail.sites.length}
          hint={`${detail.sites.filter((site) => site.is_active).length} açık`}
        />
        <StatTile
          icon={MessagesSquare}
          tone="violet"
          label="Konuşma · son 30 gün"
          value={conversations30d}
        />
        <StatTile
          icon={Users}
          tone="mint"
          label="Ekip üyesi"
          value={memberTotal}
        />
        <StatTile
          icon={SlidersHorizontal}
          tone="cyan"
          label="Etkin özel limit"
          value={detail.overrides.length}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Panel title="Abonelik">
          {sub ? (
            <dl className="grid gap-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-body">Plan</dt>
                <dd className="font-medium text-ink">
                  {sub.plan_name ?? sub.plan_id}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-body">Faturalama</dt>
                <dd className="text-ink">
                  {sub.billing_mode === "provider"
                    ? "Ödeme sağlayıcısı"
                    : "Manuel fatura"}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-body">Dönem</dt>
                <dd className="text-ink">
                  {formatDate(sub.current_period_start)} –{" "}
                  {formatDate(sub.current_period_end)}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-body">Abonelik kaydı yok.</p>
          )}
        </Panel>
        <Panel title="Ekip">
          {memberTotal ? (
            <ul className="flex flex-wrap gap-2">
              {Object.entries(detail.members).map(([role, count]) => (
                <li key={role}>
                  <Badge>
                    <span className="font-semibold">{count}</span>
                    {roleLabels[role] ?? role}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-body">Üye yok.</p>
          )}
        </Panel>
        <Panel title="Destek erişimi (30 gün)">
          {detail.support_grants.length ? (
            <ul className="grid gap-2 text-sm">
              {detail.support_grants.map((grant) => (
                <li key={grant.id}>
                  <span className="font-medium text-ink">
                    {grant.support_user}
                  </span>{" "}
                  · {supportReasons[grant.reason] ?? grant.reason}
                  <span className="block text-xs text-body">
                    {formatDateTime(grant.starts_at)} –{" "}
                    {formatDateTime(grant.revoked_at ?? grant.expires_at)}
                    {grant.revoked_at ? " (erken kapatıldı)" : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-body">
              Erişim yok. Konuşma içeriği yalnız müşteri Gizlilik sayfasından
              erişim verirse görülebilir.
            </p>
          )}
        </Panel>
      </div>

      <h2 className="mt-9 mb-3 text-lg font-semibold tracking-tight text-ink">
        Kullanım ve limitler
      </h2>
      <DataTable caption="Kullanım ve limitler">
        <thead>
          <tr>
            <th scope="col" className={th}>
              Limit
            </th>
            <th scope="col" className={th}>
              Kullanım
            </th>
            <th scope="col" className={th}>
              Uyarı limiti
            </th>
            <th scope="col" className={th}>
              Sert limit
            </th>
            <th scope="col" className={th}>
              Ek pay
            </th>
            <th scope="col" className={th}>
              Kaynak
            </th>
          </tr>
        </thead>
        <tbody>
          {detail.usage.map((row) => {
            const full = row.hard_limit !== null && row.used >= row.hard_limit;
            return (
              <tr key={row.metric}>
                <th scope="row" className={`${td} font-medium`}>
                  {metricLabel(row.metric)}
                </th>
                <td className={td}>
                  <span className="block w-40">
                    <span className="flex items-center gap-2 tabular-nums">
                      {formatNumber(row.used)}
                      <span className="text-body">
                        / {formatNumber(row.hard_limit)}
                      </span>
                      {full ? <Badge tone="amber">Dolu</Badge> : null}
                    </span>
                    <Meter
                      value={row.used}
                      max={row.hard_limit}
                      className="mt-1.5"
                    />
                  </span>
                </td>
                <td className={td}>{formatNumber(row.soft_limit)}</td>
                <td className={td}>{formatNumber(row.hard_limit)}</td>
                <td className={td}>{formatNumber(row.grace_amount ?? 0)}</td>
                <td className={td}>
                  {row.overridden ? (
                    <Badge tone="violet">Özel limit</Badge>
                  ) : (
                    "Plan"
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </DataTable>

      {detail.overrides.length ? (
        <ul className="mt-3 grid gap-1 text-sm text-body">
          {detail.overrides.map((override) => (
            <li key={override.id}>
              {metricLabel(override.metric)}: {override.reason_code},{" "}
              {override.expires_at
                ? `${formatDate(override.expires_at)} tarihine kadar`
                : "süresiz"}
            </li>
          ))}
        </ul>
      ) : null}

      {canWrite ? (
        <div className="mt-8 grid gap-5 xl:grid-cols-2">
          <Panel
            title="Limit değiştir"
            description="Boş bırakılan alan plan değerini korur. Aynı limitteki önceki değişikliğin yerine geçer."
          >
            <ActionForm
              action={setOverrideAction}
              label="Limit değiştir"
              submitLabel="Limiti kaydet"
              pendingLabel="Kaydediliyor…"
            >
              <input
                type="hidden"
                name="organizationId"
                value={detail.organization.id}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="override-metric" className={labelClass}>
                    Limit
                  </label>
                  <select
                    id="override-metric"
                    name="metric"
                    required
                    defaultValue=""
                    className={fieldClass}
                  >
                    <option value="" disabled>
                      Seçin
                    </option>
                    {Object.entries(entitlementMetrics).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="override-expires" className={labelClass}>
                    Bitiş tarihi (isteğe bağlı)
                  </label>
                  <input
                    id="override-expires"
                    name="expiresOn"
                    type="date"
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="override-soft" className={labelClass}>
                    Uyarı limiti
                  </label>
                  <input
                    id="override-soft"
                    name="softLimit"
                    inputMode="numeric"
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="override-hard" className={labelClass}>
                    Sert limit
                  </label>
                  <input
                    id="override-hard"
                    name="hardLimit"
                    inputMode="numeric"
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="override-grace" className={labelClass}>
                    Ek pay
                  </label>
                  <input
                    id="override-grace"
                    name="graceAmount"
                    inputMode="numeric"
                    className={fieldClass}
                  />
                </div>
              </div>
              <JustificationFields idPrefix="override" />
            </ActionForm>
          </Panel>

          <div className="grid gap-5">
            {sub ? (
              <Panel
                title="Plan değiştir"
                description={
                  sub.billing_mode === "provider"
                    ? "Bu aboneliği ödeme sağlayıcısı yönetiyor; plan sağlayıcıdan değişir."
                    : "Mevcut kullanım korunur; daha düşük plan yalnız bir sonraki aşımı engeller."
                }
              >
                <ActionForm
                  action={changePlanAction}
                  label="Plan değiştir"
                  submitLabel="Planı değiştir"
                  pendingLabel="Değiştiriliyor…"
                >
                  <input
                    type="hidden"
                    name="organizationId"
                    value={detail.organization.id}
                  />
                  <div>
                    <label htmlFor="plan-id" className={labelClass}>
                      Yeni plan
                    </label>
                    <select
                      id="plan-id"
                      name="planId"
                      required
                      defaultValue=""
                      className={fieldClass}
                    >
                      <option value="" disabled>
                        Seçin
                      </option>
                      {detail.plans
                        .filter((plan) => plan.id !== sub.plan_id)
                        .map((plan) => (
                          <option key={plan.id} value={plan.id}>
                            {plan.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <JustificationFields
                    idPrefix="plan"
                    reasons={[
                      "UPGRADE",
                      "DOWNGRADE",
                      "SALES_AGREEMENT",
                      "CUSTOMER_REQUEST",
                      "PILOT_PROGRAM",
                    ]}
                  />
                </ActionForm>
              </Panel>
            ) : null}

            {/* Kept mounted after the last removal so its result stays visible. */}
            <Panel
              title="Özel limiti kaldır"
              description={
                detail.overrides.length
                  ? "Plan limiti yeniden geçerli olur."
                  : "Etkin özel limit yok."
              }
            >
              <ActionForm
                action={revokeOverrideAction}
                label="Özel limiti kaldır"
                submitLabel="Kaldır"
                pendingLabel="Kaldırılıyor…"
              >
                <input
                  type="hidden"
                  name="organizationId"
                  value={detail.organization.id}
                />
                <div>
                  <label htmlFor="revoke-metric" className={labelClass}>
                    Limit
                  </label>
                  <select
                    id="revoke-metric"
                    name="metric"
                    required
                    defaultValue=""
                    className={fieldClass}
                  >
                    <option value="" disabled>
                      Seçin
                    </option>
                    {detail.overrides.map((override) => (
                      <option key={override.id} value={override.metric}>
                        {metricLabel(override.metric)}
                      </option>
                    ))}
                  </select>
                </div>
                <JustificationFields idPrefix="revoke" />
              </ActionForm>
            </Panel>
          </div>
        </div>
      ) : (
        <p className="mt-6 text-sm text-body">
          Plan ve limit değişikliği yalnız yönetici ve faturalama rolündedir.
        </p>
      )}

      <h2 className="mt-9 mb-3 text-lg font-semibold tracking-tight text-ink">
        Siteler
      </h2>
      {detail.sites.length ? (
        <DataTable caption="Siteler">
          <thead>
            <tr>
              <th scope="col" className={th}>
                Site
              </th>
              <th scope="col" className={th}>
                Alan adı
              </th>
              <th scope="col" className={th}>
                Konuşma (30 gün)
              </th>
              <th scope="col" className={th}>
                Son mesaj
              </th>
              <th scope="col" className={th}>
                Durum
              </th>
            </tr>
          </thead>
          <tbody>
            {detail.sites.map((site) => (
              <tr key={site.id}>
                <th scope="row" className={`${td} font-medium`}>
                  {site.name}
                </th>
                <td className={td}>{site.hostname ?? "—"}</td>
                <td className={td}>{site.conversations_30d}</td>
                <td className={td}>{formatDateTime(site.last_message_at)}</td>
                <td className={td}>
                  {site.is_active ? (
                    <Badge tone="mint">Açık</Badge>
                  ) : (
                    <Badge>Kapalı</Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      ) : (
        <EmptyState title="Site yok" />
      )}

      <h2 className="mt-9 mb-3 text-lg font-semibold tracking-tight text-ink">
        Cael işlemleri
      </h2>
      {actions.length ? (
        <ul className="grid gap-2">
          {actions.slice(0, 20).map((item) => (
            <li
              key={item.action_id}
              className="rounded-xl border border-line bg-paper px-4 py-3 text-sm"
            >
              <span className="font-medium text-ink">{item.staff_name}</span>{" "}
              <span className="text-body">
                · {formatDateTime(item.created_at)} ·{" "}
                {actionLabels[item.action] ?? item.action}
              </span>
              <span className="block text-ink">{item.justification}</span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Bu müşteri için Cael işlemi yok" />
      )}
    </>
  );
}
