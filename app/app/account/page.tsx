import {
  ArrowUpRight,
  Bell,
  BellRing,
  ChevronDown,
  FileText,
  Globe,
  ShieldCheck,
  UserCog,
  UserRound,
  Users,
  Webhook,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import { loadBillingOverview } from "@/lib/billing/repository";
import { cn } from "@/lib/cn";
import { readSupabasePublicConfig } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import {
  accountNavGroups,
  accountSectionMeta,
  parseAccountSection,
  type AccountSection,
} from "@/lib/workspace/account-settings";
import { lineDefinitions, lineOrDefault } from "@/lib/workspace/assistant-line";
import { loadAssistantLine } from "@/lib/workspace/assistant-line-repository";
import { loadAssistantList } from "@/lib/workspace/assistant-list-repository";

import { initials } from "../_components/AppShell";
import { MfaSettingsPanel } from "./_components/MfaSettingsPanel";
import { PasswordChangeForm } from "./_components/PasswordChangeForm";
import { ProfileNameForm } from "./_components/ProfileNameForm";

export const metadata: Metadata = {
  title: "Hesap ayarları",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const sectionIcons: Record<AccountSection, LucideIcon> = {
  reports: FileText,
  alerts: BellRing,
  operator: UserRound,
  notifications: Bell,
  team: Users,
  domain: Globe,
  webhooks: Webhook,
  profile: UserCog,
  mfa: ShieldCheck,
};

const roleLabels: Record<string, string> = {
  owner: "Sahip",
  admin: "Yönetici",
  editor: "Editör",
  sales: "Satış",
  viewer: "Görüntüleyici",
};

const metricLabels: Record<string, string> = {
  agent: "Temsilci",
  site: "Site",
  message: "Mesaj",
  ingestion: "İçerik tarama",
  storage: "Depolama",
  seat: "Kullanıcı",
  connector: "Bağlantı",
  llm_cost_micros: "Model bütçesi",
};

const dateFormatter = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
});

function PlannedNotice({
  title,
  detail,
  actionHref,
  actionLabel,
}: {
  title: string;
  detail: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <div className="border-line bg-mist/60 rounded-[1.25rem] border p-5">
      <span className="bg-paper border-line text-body inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold">
        Henüz bağlı değil
      </span>
      <h3 className="mt-3 font-semibold">{title}</h3>
      <p className="text-body mt-1 max-w-xl text-sm">{detail}</p>
      {actionHref && actionLabel ? (
        <Link
          href={actionHref}
          className="bg-ink focus-ring mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-white hover:bg-black"
        >
          {actionLabel}
          <ArrowUpRight aria-hidden="true" className="size-4" />
        </Link>
      ) : null}
    </div>
  );
}

export default async function AccountSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!readSupabasePublicConfig(process.env)) redirect("/login");
  let context;
  try {
    context = await requireAuthorization();
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401) {
      redirect("/login?next=/app/account");
    }
    throw error;
  }

  const membership = context.activeMembership;
  const params = await searchParams;
  const activeSection = parseAccountSection(params.section);
  const meta = accountSectionMeta(activeSection);
  const client = await createClient();
  const isAdmin = hasPermission(membership.role, "organization:update");
  const canSeeConnectors =
    membership.role === "owner" ||
    membership.role === "admin" ||
    membership.role === "sales";

  const [
    profileResult,
    assistants,
    billing,
    lineState,
    memberCountResult,
    domainsResult,
    connectorsResult,
    mfaResult,
  ] = await Promise.all([
    client
      .from("profiles")
      .select("display_name")
      .eq("id", context.user.id)
      .maybeSingle(),
    activeSection === "reports"
      ? loadAssistantList(membership.organization_id).catch(() => null)
      : Promise.resolve(null),
    activeSection === "alerts"
      ? loadBillingOverview(membership.organization_id).catch(() => null)
      : Promise.resolve(null),
    activeSection === "profile"
      ? loadAssistantLine(membership.organization_id)
      : Promise.resolve(null),
    activeSection === "team"
      ? client
          .from("memberships")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", membership.organization_id)
      : Promise.resolve({ count: null, error: null }),
    activeSection === "domain"
      ? client
          .from("domains")
          .select("id, hostname, environment, verified_at")
          .eq("organization_id", membership.organization_id)
          .order("created_at", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: null, error: null }),
    activeSection === "webhooks" && canSeeConnectors
      ? client
          .from("connector_configs")
          .select("id, kind, name, enabled")
          .eq("organization_id", membership.organization_id)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: null, error: null }),
    activeSection === "mfa"
      ? client.auth.mfa.listFactors().catch(() => null)
      : Promise.resolve(null),
  ]);

  const email = context.user.email ?? null;
  const displayName =
    profileResult.data?.display_name?.trim() ||
    email?.split("@")[0] ||
    "Hesabım";

  return (
    <div className="pt-2">
      <div className="border-line bg-paper shadow-card overflow-hidden rounded-[1.5rem] border">
        <div className="border-line border-b px-5 py-4 sm:px-6">
          <h1 className="font-display text-lg font-semibold tracking-tight">
            Hesap ayarları
          </h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[16.5rem_minmax(0,1fr)]">
          <aside className="border-line border-b p-4 lg:border-r lg:border-b-0">
            <nav aria-label="Hesap ayarları bölümleri" className="space-y-5">
              {accountNavGroups.map((group) => (
                <div key={group.label}>
                  <p className="text-body px-3 text-[0.6875rem] font-semibold tracking-[0.08em] uppercase">
                    {group.label}
                  </p>
                  <ul className="mt-1.5 space-y-0.5">
                    {group.items.map((item) => {
                      const active = item.id === activeSection;
                      const Icon = sectionIcons[item.id];
                      return (
                        <li key={item.id}>
                          <Link
                            href={`/app/account?section=${item.id}`}
                            aria-current={active ? "page" : undefined}
                            className={cn(
                              "focus-ring flex min-h-10 items-center gap-2.5 rounded-xl px-3 text-sm transition-colors",
                              active
                                ? "border-l-ink bg-mist text-ink border-l-2 font-semibold"
                                : "text-body hover:bg-mist/70 hover:text-ink font-medium",
                            )}
                          >
                            <Icon
                              aria-hidden="true"
                              className="size-4 shrink-0"
                            />
                            <span className="truncate">{item.label}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>
          </aside>

          <section
            aria-labelledby="account-section-title"
            className="min-w-0 p-5 sm:p-8"
          >
            <p className="text-body text-[0.6875rem] font-semibold tracking-[0.08em] uppercase">
              {meta.group}
            </p>
            <h2
              id="account-section-title"
              className="font-display mt-1 text-[1.5rem] leading-tight font-semibold tracking-tight"
            >
              {meta.title}
            </h2>
            <p className="text-body mt-1 max-w-2xl text-sm">
              {meta.description}
            </p>

            <div className="mt-6">
              {activeSection === "reports" ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-body text-xs">
                      {assistants
                        ? `${assistants.length} temsilci listeleniyor`
                        : "Temsilci listesi şu an alınamadı."}
                    </p>
                    <span className="bg-mist text-body rounded-full px-3 py-1 text-xs font-semibold">
                      Zamanlanmış e-posta gönderimi henüz bağlı değil
                    </span>
                  </div>

                  {assistants && assistants.length > 0 ? (
                    <div className="border-line overflow-hidden rounded-[1.25rem] border">
                      <div className="border-line bg-mist/60 text-body hidden grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] items-center gap-4 border-b px-5 py-2.5 text-[0.6875rem] font-semibold tracking-[0.08em] uppercase sm:grid">
                        <span>Temsilci</span>
                        <span className="text-center">Günlük</span>
                        <span className="text-center">Haftalık</span>
                      </div>
                      <ul className="divide-line divide-y">
                        {assistants.map((bot, index) => (
                          <li key={bot.siteId}>
                            <details open={index === 0} className="group">
                              <summary className="hover:bg-mist/40 flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 sm:grid sm:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem]">
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <ChevronDown
                                    aria-hidden="true"
                                    className="text-body size-4 shrink-0 transition group-open:rotate-180"
                                  />
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold">
                                      {bot.name}
                                    </p>
                                    <p className="text-body truncate text-xs">
                                      {email
                                        ? `Alıcı: ${email}`
                                        : bot.siteName}
                                    </p>
                                  </div>
                                </div>
                                <div className="hidden justify-center sm:flex">
                                  <span className="bg-mist text-body rounded-full px-2.5 py-0.5 text-xs font-medium">
                                    Kapalı
                                  </span>
                                </div>
                                <div className="hidden justify-center sm:flex">
                                  <span className="bg-mist text-body rounded-full px-2.5 py-0.5 text-xs font-medium">
                                    Kapalı
                                  </span>
                                </div>
                              </summary>
                              <div className="border-line bg-mist/30 grid gap-4 border-t p-5 md:grid-cols-2">
                                <div className="border-line bg-paper rounded-2xl border p-4">
                                  <h3 className="text-sm font-semibold">
                                    Günlük rapor
                                  </h3>
                                  <p className="text-body mt-0.5 text-xs">
                                    Her sabah bir önceki günü özetler.
                                  </p>
                                  <label className="mt-3 block text-xs font-medium">
                                    Alıcılar
                                    <input
                                      type="text"
                                      disabled
                                      defaultValue={email ?? ""}
                                      className="border-line bg-mist/60 text-body mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                                    />
                                  </label>
                                  <p className="text-body mt-1 text-[0.6875rem]">
                                    Birden fazla adresi virgülle ayırın.
                                  </p>
                                </div>
                                <div className="border-line bg-paper rounded-2xl border p-4">
                                  <h3 className="text-sm font-semibold">
                                    Haftalık rapor
                                  </h3>
                                  <p className="text-body mt-0.5 text-xs">
                                    Haftada bir son 7 günü özetler.
                                  </p>
                                  <label className="mt-3 block text-xs font-medium">
                                    Tercih edilen gün
                                    <select
                                      disabled
                                      defaultValue="friday"
                                      className="border-line bg-mist/60 text-body mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                                    >
                                      <option value="monday">Pazartesi</option>
                                      <option value="friday">Cuma</option>
                                    </select>
                                  </label>
                                  <label className="mt-3 block text-xs font-medium">
                                    Alıcılar
                                    <input
                                      type="text"
                                      disabled
                                      defaultValue={email ?? ""}
                                      className="border-line bg-mist/60 text-body mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                                    />
                                  </label>
                                </div>
                              </div>
                            </details>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="text-body text-sm">
                      Rapor tanımlanacak aktif temsilci henüz yok.
                    </p>
                  )}

                  <div className="border-line flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                    <p className="text-body text-xs">
                      E-posta gönderim servisi bağlandığında rapor tercihleri
                      buradan etkinleştirilecektir.
                    </p>
                    <button
                      type="button"
                      disabled
                      className="bg-mist text-body inline-flex min-h-10 cursor-not-allowed items-center rounded-full px-5 text-sm font-semibold opacity-75"
                    >
                      Değişiklikleri kaydet
                    </button>
                  </div>
                </div>
              ) : null}

              {activeSection === "alerts" ? (
                <div className="space-y-4">
                  {billing && billing.alerts.length > 0 ? (
                    <ul className="divide-line border-line divide-y rounded-[1.25rem] border">
                      {billing.alerts.map((alert) => (
                        <li
                          key={alert.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                        >
                          <div>
                            <p className="text-sm font-semibold">
                              {metricLabels[alert.metric] ?? alert.metric} ·{" "}
                              {alert.kind === "hard_limit"
                                ? "Üst sınır aşıldı"
                                : "Uyarı eşiği"}
                            </p>
                            <p className="text-body mt-0.5 text-xs">
                              Kullanım: {alert.used} / Eşik: {alert.threshold}
                            </p>
                          </div>
                          <span className="text-body text-xs">
                            {dateFormatter.format(new Date(alert.createdAt))}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="border-line bg-mist/60 rounded-[1.25rem] border p-5">
                      <p className="text-sm font-semibold">
                        Açık kullanım uyarısı yok
                      </p>
                      <p className="text-body mt-1 text-sm">
                        Paket kotanız eşiğe yaklaştığında uyarılar burada
                        listelenir.
                      </p>
                    </div>
                  )}
                  <Link
                    href="/app/billing"
                    className="bg-ink focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-white hover:bg-black"
                  >
                    Plan ve kullanımı gör
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                  </Link>
                </div>
              ) : null}

              {activeSection === "operator" ? (
                <div className="space-y-6">
                  <div className="flex items-center gap-4">
                    <span
                      aria-hidden="true"
                      className="bg-cael-soft text-cael-ink grid size-14 shrink-0 place-items-center rounded-full text-base font-semibold"
                    >
                      {initials(displayName)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{displayName}</p>
                      <p className="text-body text-sm">
                        {roleLabels[membership.role] ?? membership.role} ·{" "}
                        {membership.organization_name}
                      </p>
                    </div>
                  </div>
                  <ProfileNameForm defaultName={displayName} email={email} />
                </div>
              ) : null}

              {activeSection === "notifications" ? (
                <PlannedNotice
                  title="E-posta ve masaüstü bildirim tercihleri"
                  detail="Canlı sohbet devralma ve yeni ziyaretçi mesajları için bildirim kuralları henüz bağlı değil. Canlı sohbet saatlerini temsilci ayarlarından düzenleyebilirsiniz."
                  actionHref="/app/live-chat"
                  actionLabel="Canlı sohbet ayarlarına git"
                />
              ) : null}

              {activeSection === "team" ? (
                <div className="border-line rounded-[1.25rem] border p-5">
                  <dl className="divide-line divide-y text-sm">
                    <div className="flex items-baseline justify-between gap-4 py-2.5">
                      <dt className="text-body">Çalışma alanı</dt>
                      <dd className="font-semibold">
                        {membership.organization_name}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-4 py-2.5">
                      <dt className="text-body">Rolünüz</dt>
                      <dd className="font-semibold">
                        {roleLabels[membership.role] ?? membership.role}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-4 py-2.5">
                      <dt className="text-body">Aktif üye</dt>
                      <dd className="font-semibold tabular-nums">
                        {memberCountResult.count ?? "—"}
                      </dd>
                    </div>
                  </dl>
                  <Link
                    href="/app/team"
                    className="bg-ink focus-ring mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-white hover:bg-black"
                  >
                    Ekip yönetimini aç
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                  </Link>
                </div>
              ) : null}

              {activeSection === "domain" ? (
                <div className="space-y-4">
                  {domainsResult.data && domainsResult.data.length > 0 ? (
                    <ul className="divide-line border-line divide-y rounded-[1.25rem] border">
                      {domainsResult.data.map((domain) => (
                        <li
                          key={domain.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm"
                        >
                          <span className="font-semibold">
                            {domain.hostname}
                          </span>
                          <span className="flex items-center gap-2">
                            <span className="bg-mist text-body rounded-full px-2.5 py-0.5 text-xs font-medium">
                              {domain.environment === "production"
                                ? "Canlı"
                                : "Önizleme"}
                            </span>
                            <span
                              className={cn(
                                "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                                domain.verified_at
                                  ? "bg-cael-soft text-cael-ink"
                                  : "bg-amber-soft text-amber-ink",
                              )}
                            >
                              {domain.verified_at ? "Doğrulandı" : "Bekliyor"}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-body text-sm">
                      Henüz kayıtlı alan adı bulunmuyor.
                    </p>
                  )}
                  <Link
                    href="/app/deploy"
                    className="bg-ink focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-white hover:bg-black"
                  >
                    Alan adlarını yönet
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                  </Link>
                </div>
              ) : null}

              {activeSection === "webhooks" ? (
                <div className="space-y-4">
                  {canSeeConnectors ? (
                    connectorsResult.data &&
                    connectorsResult.data.length > 0 ? (
                      <ul className="divide-line border-line divide-y rounded-[1.25rem] border">
                        {connectorsResult.data.map((item) => (
                          <li
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm"
                          >
                            <span className="font-semibold">{item.name}</span>
                            <span
                              className={cn(
                                "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                                item.enabled
                                  ? "bg-cael-soft text-cael-ink"
                                  : "bg-mist text-body",
                              )}
                            >
                              {item.enabled ? "Etkin" : "Pasif"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-body text-sm">
                        Henüz yapılandırılmış webhook veya dış bağlantı yok.
                      </p>
                    )
                  ) : (
                    <p className="text-body text-sm">
                      Bağlantıları yalnızca sahip, yönetici veya satış rolündeki
                      üyeler görüntüleyebilir.
                    </p>
                  )}
                  <Link
                    href="/app/connections"
                    className="bg-ink focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-white hover:bg-black"
                  >
                    Bağlantıları aç
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                  </Link>
                </div>
              ) : null}

              {activeSection === "profile" ? (
                <div className="space-y-6">
                  <ProfileNameForm defaultName={displayName} email={email} />
                  <PasswordChangeForm />
                  <div className="border-line rounded-[1.25rem] border p-5">
                    <dl className="divide-line divide-y text-sm">
                      <div className="flex items-baseline justify-between gap-4 py-2.5">
                        <dt className="text-body">Aktif çalışma alanı</dt>
                        <dd className="font-semibold">
                          {membership.organization_name}
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-4 py-2.5">
                        <dt className="text-body">İşletme türü</dt>
                        <dd className="font-semibold">
                          {
                            lineDefinitions[
                              lineOrDefault(
                                lineState?.status === "chosen"
                                  ? lineState.line
                                  : null,
                              )
                            ].label
                          }
                        </dd>
                      </div>
                    </dl>
                    <div className="mt-4 flex flex-wrap gap-2.5">
                      <Link
                        href="/app/business"
                        className="border-line hover:border-edge focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold"
                      >
                        İşletme türünü değiştir
                        <ArrowUpRight aria-hidden="true" className="size-4" />
                      </Link>
                      {isAdmin ? (
                        <Link
                          href="/app/privacy"
                          className="border-line hover:border-edge focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold"
                        >
                          Veri ve gizlilik
                          <ArrowUpRight aria-hidden="true" className="size-4" />
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}

              {activeSection === "mfa" ? (
                <MfaSettingsPanel
                  factors={(mfaResult?.data?.totp ?? [])
                    .filter((factor) => factor.status === "verified")
                    .map((factor) => ({
                      id: factor.id,
                      friendlyName:
                        factor.friendly_name?.trim() || "Cael Doğrulayıcı",
                      createdAt: factor.created_at ?? null,
                    }))}
                />
              ) : null}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
