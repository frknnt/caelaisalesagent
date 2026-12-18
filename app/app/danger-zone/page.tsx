import { TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { DEFAULT_RETENTION, type RetentionPolicy } from "@/lib/privacy/types";
import { createClient } from "@/lib/supabase/server";

import {
  AssistantPage,
  NotConnected,
  card,
} from "../_components/AssistantPage";
import { FilterChips } from "../_components/FilterChips";
import {
  DeleteSiteForm,
  PurgeForm,
  RetentionForm,
} from "./_components/DangerForms";

export const metadata: Metadata = {
  title: "Tehlikeli bölge",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function DangerZonePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/danger-zone");
    throw error;
  }
  const { organization_id: organizationId, role } = context.activeMembership;
  const params = await searchParams;
  const supabase = await createClient();
  const [{ data: sites, error }, { data: stored, error: policyError }] =
    await Promise.all([
      supabase
        .from("sites")
        .select("id, name")
        .eq("organization_id", organizationId)
        .eq("is_active", true)
        .order("created_at", { ascending: true }),
      supabase
        .from("retention_policies")
        .select(
          "conversation_days, inactive_visitor_days, analytics_event_days, widget_session_days, audit_event_days, request_record_days",
        )
        .eq("organization_id", organizationId)
        .maybeSingle(),
    ]);
  if (error || policyError) throw new Error("danger_zone_unavailable");
  const site =
    sites.find((item) => item.id === params.site) ?? sites.at(-1) ?? null;
  const policy: RetentionPolicy = stored ?? DEFAULT_RETENTION;
  const officer = role === "owner" || role === "admin";

  return (
    <AssistantPage
      title="Tehlikeli bölge"
      intro="Saklama süreleri ve kalıcı silme. Buradaki silme işlemleri geri alınamaz."
    >
      {sites.length > 1 ? (
        <FilterChips
          label="Site"
          options={sites.map((item) => ({
            key: item.id,
            label: item.name,
            href: `/app/danger-zone?site=${item.id}`,
            active: item.id === site?.id,
          }))}
        />
      ) : null}

      <section className={card} aria-labelledby="retention-title">
        <h2 id="retention-title" className="text-xl font-medium">
          Konuşmalar
        </h2>
        <p className="text-body mt-2 max-w-2xl text-sm">
          Son mesajı bu süreden eski konuşmalar günlük çalışmada silinir. Süre
          tüm çalışma alanı için geçerlidir; diğer süreler Gizlilik
          sayfasındadır.
        </p>
        {officer ? null : (
          <p className="text-body mt-2 text-sm">
            Süreyi yalnız sahip ve yöneticiler değiştirir.
          </p>
        )}
        <RetentionForm policy={policy} canEdit={officer} />
      </section>

      {site ? (
        <section
          className="rounded-[1.5rem] border border-red-200 bg-red-50/40 p-6 sm:p-7"
          aria-labelledby="purge-title"
        >
          <div className="flex items-center gap-2">
            <TriangleAlert aria-hidden="true" className="size-5 text-red-700" />
            <h2 id="purge-title" className="text-xl font-medium">
              Konuşmaları sil
            </h2>
          </div>
          <p className="text-body mt-2 max-w-2xl text-sm">
            {site.name} sitesinin tüm konuşmaları, mesajları, formları ve
            potansiyel müşteri puanları kalıcı olarak silinir. Analiz sayıları
            kalır ama kimseyi göstermez. Bu işlem geri alınamaz.
          </p>
          {role === "owner" ? (
            <PurgeForm siteId={site.id} siteName={site.name} />
          ) : (
            <p className="mt-4 text-sm font-medium">
              Toplu silmeyi yalnız çalışma alanı sahibi yapabilir.
            </p>
          )}
        </section>
      ) : null}

      {site ? (
        <section
          id="delete"
          className="rounded-[1.5rem] border border-red-200 bg-red-50/40 p-6 sm:p-7"
          aria-labelledby="delete-title"
        >
          <div className="flex items-center gap-2">
            <TriangleAlert aria-hidden="true" className="size-5 text-red-700" />
            <h2 id="delete-title" className="text-xl font-medium">
              Temsilciyi sil
            </h2>
          </div>
          <p className="text-body mt-2 max-w-2xl text-sm">
            {site.name} sitesinin temsilcisi; eğitim verisi, konuşmaları,
            potansiyel müşterileri ve alan adlarıyla birlikte kalıcı olarak
            silinir. Sitedeki widget çalışmayı bırakır. Bu işlem geri alınamaz.
          </p>
          {role === "owner" ? (
            <DeleteSiteForm
              key={site.id}
              siteId={site.id}
              siteName={site.name}
            />
          ) : (
            <p className="mt-4 text-sm font-medium">
              Temsilciyi yalnız çalışma alanı sahibi silebilir.
            </p>
          )}
        </section>
      ) : null}

      <NotConnected
        title="Potansiyel müşteri verisi"
        body="Potansiyel müşteri puanları konuşmayla birlikte saklanır ve konuşmayla birlikte silinir. Konuşmaları bırakıp yalnız bu kayıtları silmek veya onlara ayrı süre vermek henüz yok."
        nextStep="Şimdilik yukarıdaki konuşma süresi ve toplu silme bu kayıtları da kapsar."
      />
      <NotConnected
        title="E-posta mesajları"
        body="Bu hesapta bağlı bir e-posta gelen kutusu olmadığı için saklanan e-posta mesajı yok."
        nextStep="E-posta kanalı Bağlantılar sayfasından bağlandığında süre ve silme burada açılır."
      />
    </AssistantPage>
  );
}
