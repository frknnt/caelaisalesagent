import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import { embedSnippet, installGuides } from "@/lib/workspace/assistant-setup";

import {
  AssistantPage,
  NotConnected,
  card,
} from "../_components/AssistantPage";
import { FilterChips } from "../_components/FilterChips";
import { InstallCode } from "./_components/InstallCode";

export const metadata: Metadata = {
  title: "Test ve yayın",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const environments = [
  { key: "production", label: "Canlı" },
  { key: "preview", label: "Önizleme" },
] as const;

export default async function DeployPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/deploy");
    throw error;
  }
  const organizationId = context.activeMembership.organization_id;
  const params = await searchParams;
  const client = await createClient();
  const { data: sites, error } = await client
    .from("sites")
    .select("id, name")
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .order("created_at", { ascending: true });
  if (error) throw new Error("deploy_unavailable");
  const site =
    sites.find((item) => item.id === params.site) ?? sites.at(-1) ?? null;
  if (!site) redirect("/app/setup");

  const [
    { data: keys, error: keyError },
    { data: domains, error: domainError },
  ] = await Promise.all([
    client
      .from("site_keys")
      .select("public_key, environment, created_at")
      .eq("site_id", site.id)
      .is("revoked_at", null)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
      .order("created_at", { ascending: false }),
    client
      .from("domains")
      .select("hostname, environment, verified_at")
      .eq("site_id", site.id)
      .order("created_at", { ascending: true }),
  ]);
  if (keyError || domainError) throw new Error("deploy_unavailable");
  const origin = (process.env.APP_BASE_URL ?? "").replace(/\/$/, "");

  return (
    <AssistantPage
      title="Test ve yayın"
      intro={`${site.name} asistanını deneyin ve sitenize ekleyin. Widget yalnız bu ortama kayıtlı alan adlarında açılır.`}
    >
      {sites.length > 1 ? (
        <FilterChips
          label="Site"
          options={sites.map((item) => ({
            key: item.id,
            label: item.name,
            href: `/app/deploy?site=${item.id}`,
            active: item.id === site.id,
          }))}
        />
      ) : null}

      <section className={card} aria-labelledby="test-title">
        <h2 id="test-title" className="text-xl font-medium">
          Test
        </h2>
        <p className="text-body mt-3 max-w-2xl">
          Yayından önce asistana müşterilerinizin soracağı birkaç soru sorun ve
          yanıtları kontrol edin. Test sohbetleri ziyaretçi verisine karışmaz.
        </p>
        <Link
          href={`/app/setup?site=${site.id}&step=launch`}
          className="focus-ring bg-night mt-4 inline-flex min-h-11 items-center rounded-full px-5 text-sm font-medium text-white"
        >
          Asistanı test et
        </Link>
      </section>

      {environments.map((environment) => {
        const key = keys.find((item) => item.environment === environment.key);
        const hosts = domains.filter(
          (item) => item.environment === environment.key,
        );
        return (
          <section
            key={environment.key}
            className={card}
            aria-labelledby={`deploy-${environment.key}`}
          >
            <h2
              id={`deploy-${environment.key}`}
              className="text-xl font-medium"
            >
              Yayın · {environment.label}
            </h2>
            {hosts.length ? (
              <ul className="mt-3 space-y-2">
                {hosts.map((host) => (
                  <li
                    key={host.hostname}
                    className="flex flex-wrap items-center gap-3 text-sm"
                  >
                    <span className="font-medium">{host.hostname}</span>
                    <span
                      className={
                        host.verified_at
                          ? "bg-cael-soft text-cael-ink rounded-full px-3 py-1 text-xs font-semibold"
                          : "bg-amber-soft text-amber-ink rounded-full px-3 py-1 text-xs font-semibold"
                      }
                    >
                      {host.verified_at ? "Doğrulandı" : "Doğrulama bekliyor"}
                    </span>
                    {host.verified_at ? (
                      <a
                        href={`https://${host.hostname}`}
                        target="_blank"
                        rel="noreferrer"
                        className="focus-ring text-cael-ink underline underline-offset-4"
                      >
                        Sitede aç
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body mt-3">Bu ortama kayıtlı alan adı yok.</p>
            )}
            {key && origin ? (
              <InstallCode
                snippet={embedSnippet(origin, key.public_key)}
                guides={installGuides}
              />
            ) : (
              <p className="text-body mt-3">
                Bu ortam için geçerli bir kurulum anahtarı yok.
              </p>
            )}
          </section>
        );
      })}

      <NotConnected
        title="Paylaşılabilir test bağlantısı ve QR kod"
        body="Widget güvenlik gereği yalnız doğrulanmış alan adlarında açılır. Herkese açık bir test sayfası için süreli, geri alınabilir bir bağlantı izni gerekir; bu izin henüz yok."
        nextStep="Şimdilik doğrulanmış alan adınızda 'Sitede aç' bağlantısıyla deneyin. Süreli test bağlantısı ve QR kod ayrı bir güvenlik incelemesiyle eklenecek."
      />
      <NotConnected
        title="Mesajlaşma kanalları"
        body="WhatsApp Business, Facebook Messenger ve Instagram için kanal sağlayıcısı bağlı değil."
        nextStep="Her kanal, işletme hesabı ve sağlayıcı onayıyla ayrı ayrı eklenecek."
      />
    </AssistantPage>
  );
}
