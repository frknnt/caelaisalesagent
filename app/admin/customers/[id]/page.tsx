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
import { readRuntimeConfig } from "@/lib/env";
import { requirePlatformSection } from "@/lib/platform/guard";
import {
  formatKurus,
  formatPlanPrice,
  quantityLabel,
} from "@/lib/billing/catalog";
import { INTERNAL_PLAN_IDS } from "@/lib/billing/pending";
import {
  listActionLog,
  listPlanRequests,
  loadOrganizationBilling,
  loadOrganizationDetail,
} from "@/lib/platform/repository";
import { billingWriters } from "@/lib/platform/roles";
import {
  entitlementMetrics,
  type EntitlementMetric,
} from "@/lib/platform/validation";

import {
  activateSubscriptionAction,
  changePlanAction,
  decidePlanRequestAction,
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
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    created?: string | string[];
    invite?: string | string[];
  }>;
}) {
  const { id } = await params;
  const { created, invite } = await searchParams;
  const context = await requirePlatformSection(
    "customers",
    `/admin/customers/${id}`,
  );
  if (!UUID.test(id)) notFound();
  const [detail, actions, billing, requests] = await Promise.all([
    loadOrganizationDetail(id),
    listActionLog(id),
    // Roles without billing access still open the customer page.
    loadOrganizationBilling(id).catch(() => null),
    listPlanRequests(id).catch(() => []),
  ]);
  if (!detail) notFound();
  const canWrite = billingWriters.includes(context.role);
  const sub = detail.subscription;
  const pending = sub?.status === "pending";
  const openRequest = requests[0] ?? null;
  // The internal manual-invoice plan is never assigned or offered by hand.
  const assignablePlans = detail.plans.filter(
    (plan) => !INTERNAL_PLAN_IDS.has(plan.id),
  );
  // Shown once after opening the customer; the link is only needed when the
  // owner already had an account and Supabase sent no e-mail.
  const runtime = readRuntimeConfig(
    process.env,
    process.env.NODE_ENV === "production" ? "production" : "development",
  );
  const inviteLink =
    created === "manual" &&
    typeof invite === "string" &&
    UUID.test(invite) &&
    runtime.ok
      ? `${runtime.value.appBaseUrl}/invite/${invite}`
      : null;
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

      {created === "mailed" || created === "manual" ? (
        <p
          role="status"
          className="mb-5 rounded-2xl bg-mint-soft p-4 text-sm leading-snug text-ink"
        >
          Müşteri açıldı.{" "}
          {created === "mailed"
            ? "Sahibine davet e-postası gönderildi."
            : "Bu e-posta adresi zaten kayıtlı olduğu için davet e-postası gönderilmedi; bağlantıyı sahibine kendiniz iletin."}
          {inviteLink ? (
            <span className="mt-2 block font-mono text-xs break-all">
              {inviteLink}
            </span>
          ) : null}
        </p>
      ) : null}
      {pending ? (
        <p
          role="note"
          className="mb-5 rounded-2xl bg-amber-soft p-4 text-sm leading-snug text-ink"
        >
          Plan bekliyor: müşteri paneli ve önizlemeyi kullanabilir, ama temsilci
          sitede canlı yanıt vermez; ziyaretçi mesajları gelen kutusuna düşer.
          Aşağıdan planı atayıp etkinleştirin.
        </p>
      ) : null}
      {openRequest ? (
        <section
          aria-labelledby="plan-request-title"
          className="mb-5 rounded-2xl border border-line bg-paper p-5"
        >
          <h2 id="plan-request-title" className="font-semibold">
            Plan talebi: {openRequest.plan_name}
          </h2>
          <p className="mt-1 text-sm text-body">
            {formatDateTime(openRequest.created_at)} tarihinde gönderildi. Şu
            anki plan: {openRequest.current_plan_name}
            {openRequest.subscription_status === "pending"
              ? " (plan bekliyor)"
              : ""}
            .
          </p>
          {openRequest.note ? (
            <p className="mt-2 rounded-xl bg-mist px-3 py-2 text-sm">
              {openRequest.note}
            </p>
          ) : null}
          {canWrite ? (
            <ActionForm
              action={decidePlanRequestAction}
              label="Plan talebi kararı"
              submitLabel="Kararı kaydet"
              pendingLabel="Kaydediliyor…"
              className="mt-4"
            >
              <input
                type="hidden"
                name="organizationId"
                value={detail.organization.id}
              />
              <input
                type="hidden"
                name="requestId"
                value={openRequest.request_id}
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
                  Onayla, planı ata
                </label>
                <label className="flex min-h-11 items-center gap-2">
                  <input
                    type="radio"
                    name="decision"
                    value="decline"
                    className="size-4 accent-cael"
                  />
                  Reddet
                </label>
              </fieldset>
              <JustificationFields
                idPrefix="plan-request"
                reasons={[
                  "CUSTOMER_REQUEST",
                  "SALES_AGREEMENT",
                  "UPGRADE",
                  "DOWNGRADE",
                  "POLICY_REVIEW",
                ]}
              />
            </ActionForm>
          ) : null}
        </section>
      ) : null}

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
              {billing ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-body">Kilitli fiyat</dt>
                  <dd className="text-right text-ink">
                    {billing.locked
                      ? `${formatPlanPrice(billing.locked.monthly_kurus)} / ay`
                      : "Fiyat kaydı yok"}
                    {billing.current &&
                    billing.locked &&
                    billing.current.monthly_kurus !==
                      billing.locked.monthly_kurus ? (
                      <span className="block text-xs text-amber-ink">
                        Güncel liste:{" "}
                        {formatKurus(billing.current.monthly_kurus)} + KDV
                      </span>
                    ) : null}
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : (
            <p className="text-sm text-body">Abonelik kaydı yok.</p>
          )}
        </Panel>
        {billing ? (
          <Panel title="Ek paketler (180 gün)">
            {billing.addons.length ? (
              <ul className="grid gap-2 text-sm">
                {billing.addons.map((addon) => (
                  <li key={addon.id} className="flex justify-between gap-3">
                    <span>
                      <span className="font-medium text-ink">
                        {addon.title}
                      </span>
                      <span className="block text-xs text-body">
                        {quantityLabel(addon.metric, addon.quantity)} ·{" "}
                        {formatDate(addon.period_start)} –{" "}
                        {formatDate(addon.period_end)}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block text-ink">
                        {formatKurus(addon.price_kurus)}
                      </span>
                      <span className="text-xs text-body">
                        {addon.status === "pending"
                          ? "Onay bekliyor"
                          : addon.status === "rejected"
                            ? "Reddedildi"
                            : addon.invoiced_at
                              ? "Faturalandı"
                              : "Faturalanacak"}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-body">Ek paket alımı yok.</p>
            )}
          </Panel>
        ) : null}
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
            {sub && pending ? (
              <Panel
                title="Planı ata ve etkinleştir"
                description="Fatura veya sözleşme tamamlandıysa planı seçin. Etkinleşince temsilci müşterinin sitesinde canlı yanıt vermeye başlar."
              >
                <ActionForm
                  action={activateSubscriptionAction}
                  label="Planı ata ve etkinleştir"
                  submitLabel="Planı ata ve etkinleştir"
                  pendingLabel="Etkinleştiriliyor…"
                >
                  <input
                    type="hidden"
                    name="organizationId"
                    value={detail.organization.id}
                  />
                  <div>
                    <label htmlFor="activate-plan-id" className={labelClass}>
                      Plan
                    </label>
                    <select
                      id="activate-plan-id"
                      name="planId"
                      required
                      defaultValue=""
                      className={fieldClass}
                    >
                      <option value="" disabled>
                        Seçin
                      </option>
                      {assignablePlans.map((plan) => (
                        <option key={plan.id} value={plan.id}>
                          {plan.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <JustificationFields
                    idPrefix="activate"
                    reasons={[
                      "SALES_AGREEMENT",
                      "PILOT_PROGRAM",
                      "CUSTOMER_REQUEST",
                    ]}
                  />
                </ActionForm>
              </Panel>
            ) : sub ? (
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
                      {assignablePlans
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
