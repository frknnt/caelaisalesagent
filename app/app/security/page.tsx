import type { Metadata } from "next";
import { ShieldBan } from "lucide-react";
import { redirect } from "next/navigation";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import {
  FILTER_LIMITS,
  filtersFromRow,
  type FilterReason,
} from "@/lib/widget/security-filters";

import {
  SettingsPageHeader,
  settingsCard,
  settingsField,
} from "../_components/SettingsPageHeader";
import { saveSecurityFilters } from "./actions";

export const metadata: Metadata = {
  title: "Güvenlik filtreleri",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const hitLabels: Record<FilterReason, string> = {
  ip_blocked: "Engelli IP",
  country_blocked: "Engelli ülke",
  spam: "Spam",
  off_topic: "Konu dışı",
};
const filterReasons = Object.keys(hitLabels) as FilterReason[];

const errorText: Record<string, string> = {
  ips: "IP listesinde geçersiz bir satır var. Tek adres (203.0.113.7) veya ağ (203.0.113.0/24) yazın.",
  countries: "Ülke kodları iki harfli ISO kodu olmalı, örneğin TR, DE, US.",
  topics: `Her konu ${FILTER_LIMITS.topicMin}–${FILTER_LIMITS.topicMax} karakter olmalı; en çok ${FILTER_LIMITS.topics} konu.`,
  spam: `Link sınırı 0–${FILTER_LIMITS.linksMax}, uzunluk sınırı ${FILTER_LIMITS.charsMin}–${FILTER_LIMITS.charsMax} karakter olmalı.`,
  save: "Ayarlar kaydedilemedi. Biraz sonra tekrar deneyin.",
  invalid: "Ayarlar kaydedilemedi. Alanları kontrol edip tekrar deneyin.",
};

const number = new Intl.NumberFormat("tr-TR");

/** Start of the panel's 24-hour window. */
function dayAgo() {
  return new Date(new Date().getTime() - 24 * 60 * 60 * 1000).toISOString();
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-4 p-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:p-6">
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-body mt-1 text-xs">{hint}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export default async function SecurityFiltersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/security");
    throw error;
  }
  const params = await searchParams;
  const organizationId = context.activeMembership.organization_id;
  const client = await createClient();
  const { data: sites, error } = await client
    .from("sites")
    .select("id, name")
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .order("name");
  if (error) throw new Error("security_filters_unavailable");
  const requested = typeof params.site === "string" ? params.site : "";
  const site = sites.find((item) => item.id === requested) ?? sites[0] ?? null;
  if (!site) redirect("/app/setup");

  const since = dayAgo();
  const [stored, hits] = await Promise.all([
    client
      .from("site_security_filters")
      .select(
        "blocked_ips, blocked_countries, spam_filter_enabled, spam_max_links, spam_max_chars, blocked_topics",
      )
      .eq("site_id", site.id)
      .maybeSingle(),
    client
      .from("widget_denial_counts")
      .select("reason, denials")
      .eq("site_id", site.id)
      .in("reason", filterReasons)
      .gte("bucket", since),
  ]);
  if (stored.error || hits.error)
    throw new Error("security_filters_unavailable");
  const filters = stored.data ? filtersFromRow(stored.data) : null;
  const totals = new Map<FilterReason, number>();
  for (const row of hits.data) {
    const reason = row.reason as FilterReason;
    totals.set(reason, (totals.get(reason) ?? 0) + row.denials);
  }
  const canManage = hasPermission(
    context.activeMembership.role,
    "agent:manage",
  );
  const problem = typeof params.error === "string" ? params.error : null;

  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <SettingsPageHeader
        siteName={site.name}
        title="Güvenlik filtreleri"
        description="İstenmeyen ziyaretçileri ve mesajları temsilciye ulaşmadan durdurun. Filtreler sabit kurallarla sunucuda uygulanır; engellenen mesaj yapay zekâya gitmez ve kredi harcamaz."
        sites={sites}
        activeSiteId={site.id}
        basePath="/app/security"
      />

      {params.saved === "1" ? (
        <p
          role="status"
          className="mb-5 rounded-xl border border-mint bg-mint-soft px-4 py-3 text-mint-ink"
        >
          Güvenlik filtreleri kaydedildi. Widget bir sonraki istekte yeni
          ayarları uygular.
        </p>
      ) : null}
      {problem ? (
        <p
          role="alert"
          className="mb-5 rounded-xl border border-rose-ink bg-rose-soft px-4 py-3 text-rose-ink"
        >
          {errorText[problem] ?? errorText.invalid}
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_22rem]">
        <form
          action={saveSecurityFilters}
          className={`${settingsCard} overflow-hidden`}
        >
          <input type="hidden" name="siteId" value={site.id} />
          <fieldset
            disabled={!canManage}
            className="divide-line divide-y disabled:opacity-65"
          >
            <legend className="sr-only">Güvenlik filtreleri</legend>

            <Section
              title="IP engeli"
              hint="Engelli adresten gelen ziyaretçi widget’ı açamaz."
            >
              <label className="text-sm font-semibold">
                Engellenen IP adresleri
                <textarea
                  name="ips"
                  rows={4}
                  defaultValue={filters?.blockedIps.join("\n") ?? ""}
                  aria-invalid={problem === "ips" || undefined}
                  placeholder={"203.0.113.7\n198.51.100.0/24"}
                  className={`${settingsField} resize-y font-mono`}
                />
              </label>
              <p className="text-body mt-2 text-xs">
                Her satıra bir adres veya CIDR ağı. En çok {FILTER_LIMITS.ips}{" "}
                kayıt.
              </p>
            </Section>

            <Section
              title="Ülke engeli"
              hint="Ziyaretçinin ülkesi barındırma platformunun bildirdiği ülkedir."
            >
              <label className="text-sm font-semibold">
                Engellenen ülke kodları
                <input
                  name="countries"
                  defaultValue={filters?.blockedCountries.join(", ") ?? ""}
                  aria-invalid={problem === "countries" || undefined}
                  placeholder="Örn. RU, KP"
                  autoCapitalize="characters"
                  className={`${settingsField} font-mono`}
                />
              </label>
              <p className="text-body mt-2 text-xs">
                İki harfli ISO kodları, virgülle ayırın. Ülke bilgisi gelmeyen
                isteklerde bu filtre uygulanmaz.
              </p>
            </Section>

            <Section
              title="Spam filtresi"
              hint="Link yığını, aşırı uzun ve tekrar eden mesajları durdurur."
            >
              <label className="border-line flex min-h-14 items-center justify-between gap-4 rounded-xl border px-4">
                <span>
                  <span className="block text-sm font-semibold">
                    Spam filtresini aç
                  </span>
                  <span className="text-body block text-xs">
                    Aynı mesajın 30 saniye içinde tekrarı her zaman engellenir.
                  </span>
                </span>
                <input
                  type="checkbox"
                  name="spamEnabled"
                  defaultChecked={filters?.spamFilterEnabled ?? false}
                  className="accent-ink size-5"
                />
              </label>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-semibold">
                  Mesajda en çok link
                  <input
                    type="number"
                    name="maxLinks"
                    min={0}
                    max={FILTER_LIMITS.linksMax}
                    required
                    defaultValue={filters?.spamMaxLinks ?? 2}
                    aria-invalid={problem === "spam" || undefined}
                    className={settingsField}
                  />
                </label>
                <label className="text-sm font-semibold">
                  En uzun mesaj (karakter)
                  <input
                    type="number"
                    name="maxChars"
                    min={FILTER_LIMITS.charsMin}
                    max={FILTER_LIMITS.charsMax}
                    required
                    defaultValue={filters?.spamMaxChars ?? 600}
                    aria-invalid={problem === "spam" || undefined}
                    className={settingsField}
                  />
                </label>
              </div>
            </Section>

            <Section
              title="Konu dışı mesajlar"
              hint="Listedeki konular geçen mesajlara sabit, nazik bir yanıt verilir."
            >
              <label className="text-sm font-semibold">
                Engellenen konular ve kelimeler
                <textarea
                  name="topics"
                  rows={4}
                  defaultValue={filters?.blockedTopics.join("\n") ?? ""}
                  aria-invalid={problem === "topics" || undefined}
                  placeholder={"bahis\nkripto para"}
                  className={`${settingsField} resize-y`}
                />
              </label>
              <p className="text-body mt-2 text-xs">
                Her satıra bir konu. Büyük/küçük harf ve Türkçe karakterler fark
                etmez; kelimenin ekli halleri de eşleşir. Ziyaretçi her zaman
                bir temsilciye bağlanmayı seçebilir.
              </p>
            </Section>

            {canManage ? (
              <div className="flex justify-end p-5 sm:p-6">
                <SubmitButton
                  label="Filtreleri kaydet"
                  pendingLabel="Kaydediliyor…"
                  className="rounded-full sm:min-w-0"
                />
              </div>
            ) : (
              <p className="text-body p-5 text-sm sm:p-6">
                Filtreleri yalnız sahip, yönetici ve düzenleyiciler
                değiştirebilir.
              </p>
            )}
          </fieldset>
        </form>

        <aside className="space-y-5">
          <section className={`${settingsCard} p-5`} aria-labelledby="hits">
            <span className="bg-cael-soft text-cael-ink grid size-11 place-items-center rounded-xl">
              <ShieldBan aria-hidden="true" className="size-5" />
            </span>
            <h2 id="hits" className="mt-5 text-xl font-semibold">
              Son 24 saat
            </h2>
            {totals.size === 0 ? (
              <p className="text-body mt-3 text-sm">
                Son 24 saatte filtreye takılan istek yok.
              </p>
            ) : (
              <ul className="mt-4 space-y-2 text-sm">
                {filterReasons
                  .filter((reason) => totals.has(reason))
                  .map((reason) => (
                    <li
                      key={reason}
                      className="flex items-center justify-between gap-3"
                    >
                      <span>{hitLabels[reason]}</span>
                      <span className="font-semibold tabular-nums">
                        {number.format(totals.get(reason) ?? 0)}
                      </span>
                    </li>
                  ))}
              </ul>
            )}
            <p className="text-body mt-4 text-xs">
              Yalnız sayılar tutulur; ziyaretçinin adresi, ülkesi veya mesajı
              saklanmaz.
            </p>
          </section>
        </aside>
      </div>
    </PageContainer>
  );
}
