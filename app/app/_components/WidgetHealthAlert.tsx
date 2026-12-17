import Link from "next/link";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { createClient } from "@/lib/supabase/server";
import { widgetHealth, type DenialReason } from "@/lib/widget/deployment";

import { rotateWidgetKey } from "../deploy/actions";

const reasonLabels: Record<DenialReason, string> = {
  revoked_key: "iptal edilmiş anahtar",
  expired_key: "süresi dolmuş anahtar",
  domain_not_allowed: "izin verilmeyen alan adı",
  site_inactive: "kapalı site",
};
const number = new Intl.NumberFormat("tr-TR");

/**
 * Tells the owner or an admin when a site's widget cannot open, and how often
 * visitors' pages were refused in the last 24 hours. Others see nothing: they
 * cannot rotate a key or add a domain. Reads only through RLS.
 */
export async function WidgetHealthAlert({
  organizationId,
  role,
  siteId,
  withActions = false,
}: {
  organizationId: string;
  role: string;
  siteId?: string;
  withActions?: boolean;
}) {
  if (role !== "owner" && role !== "admin") return null;
  const client = await createClient();
  let siteQuery = client
    .from("sites")
    .select("id, name")
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .order("created_at", { ascending: true });
  if (siteId) siteQuery = siteQuery.eq("id", siteId);
  const { data: sites } = await siteQuery;
  if (!sites?.length) return null;
  const ids = sites.map((site) => site.id);
  const now = new Date().getTime();
  const since = new Date(now - 25 * 60 * 60 * 1000).toISOString();
  const [keys, domains, denials] = await Promise.all([
    client
      .from("site_keys")
      .select(
        "site_id, public_key, environment, revoked_at, expires_at, created_at",
      )
      .eq("organization_id", organizationId)
      .in("site_id", ids)
      .order("created_at", { ascending: false }),
    client
      .from("domains")
      .select(
        "site_id, environment, verification_method, verified_at, expires_at",
      )
      .eq("organization_id", organizationId)
      .in("site_id", ids),
    client
      .from("widget_denial_counts")
      .select("site_id, reason, bucket, denials, last_denied_at")
      .eq("organization_id", organizationId)
      .in("site_id", ids)
      .gte("bucket", since),
  ]);
  // A health hint is never worth breaking the page for.
  if (keys.error || domains.error || denials.error) return null;

  const reports = sites
    .map((site) => ({
      site,
      health: widgetHealth(
        {
          keys: keys.data.filter((row) => row.site_id === site.id),
          domains: domains.data.filter((row) => row.site_id === site.id),
          denials: denials.data.filter((row) => row.site_id === site.id),
          configured: process.env.CAEL_WIDGET_SITE_KEY,
        },
        now,
      ),
    }))
    .filter(({ health }) => health.problem || health.noHost || health.denied);
  if (!reports.length) return null;

  return (
    <div className="grid gap-3">
      {reports.map(({ site, health }) => {
        const broken = Boolean(
          health.problem || health.noHost || health.staleKeyInUse,
        );
        const needsKey =
          Boolean(health.problem) ||
          health.staleKeyInUse ||
          !health.active.length;
        const summary = Object.entries(health.recent)
          .map(
            ([reason, count]) =>
              `${reasonLabels[reason as DenialReason]}: ${number.format(count)}`,
          )
          .join(", ");
        return (
          <section
            key={site.id}
            role={broken ? "alert" : "status"}
            aria-label={`${site.name} widget durumu`}
            className={
              broken
                ? "border-rose-ink bg-rose-soft text-rose-ink border px-4 py-3"
                : "border-amber-ink bg-amber-soft text-amber-ink border px-4 py-3"
            }
          >
            <p className="font-semibold">
              {health.problem === "revoked"
                ? `${site.name}: canlı widget anahtarı iptal edildi.`
                : health.problem === "expired"
                  ? `${site.name}: canlı widget anahtarının süresi doldu.`
                  : health.noHost && !health.active.length
                    ? `${site.name}: etkin widget anahtarı yok.`
                    : health.noHost
                      ? `${site.name}: widget'ın açılabileceği doğrulanmış alan adı yok.`
                      : health.staleKeyInUse
                        ? `${site.name}: sitenizdeki bir sayfa iptal edilmiş veya süresi dolmuş anahtar kullanıyor.`
                        : `${site.name}: widget bazı sayfalarda açılmadı.`}
            </p>
            <p className="mt-1 text-sm">
              {broken
                ? "Ziyaretçileriniz bu sayfalarda sohbeti göremiyor. "
                : health.recent.domain_not_allowed
                  ? "Kurulum kodu kayıtlı olmayan bir alan adında kullanılıyor olabilir. "
                  : "Yeni anahtardan önce eski kodla gelen istekler reddedildi. "}
              {needsKey
                ? health.replacement
                  ? `${withActions ? "Aşağıdaki" : "Test ve yayın sayfasındaki"} güncel canlı kurulum koduyla sitenizdeki kodu değiştirin veya yeni bir anahtar oluşturun.`
                  : "Yeni bir canlı anahtar oluşturup sitenizdeki kurulum kodunu güncelleyin."
                : health.noHost
                  ? "Alan adınızı ekleyin ve doğrulayın."
                  : health.recent.domain_not_allowed
                    ? "Alan adlarınızı kontrol edin."
                    : "Eski kodu kullanan sayfa kalmadığından emin olun."}
            </p>
            {health.denied ? (
              <p className="mt-1 text-sm">
                Son 24 saatte {number.format(health.denied)} açılış isteği
                reddedildi ({summary}).
              </p>
            ) : null}
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {withActions && needsKey ? (
                <form action={rotateWidgetKey}>
                  <input type="hidden" name="siteId" value={site.id} />
                  <SubmitButton
                    label="Yeni canlı anahtar oluştur"
                    pendingLabel="Oluşturuluyor…"
                  />
                </form>
              ) : null}
              {health.noHost && !needsKey ? (
                <Link
                  href={`/app/setup?site=${site.id}&step=launch`}
                  className="focus-ring inline-flex min-h-11 items-center rounded-full border border-current px-5 text-sm font-semibold"
                >
                  Alan adı ekle ve doğrula
                </Link>
              ) : null}
              {!withActions ? (
                <Link
                  href={`/app/deploy?site=${site.id}`}
                  className="focus-ring inline-flex min-h-11 items-center rounded-full border border-current px-5 text-sm font-semibold"
                >
                  Test ve yayına git
                </Link>
              ) : null}
            </div>
          </section>
        );
      })}
    </div>
  );
}
