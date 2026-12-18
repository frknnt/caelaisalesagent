import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BrainCircuit, Check, ShieldCheck } from "lucide-react";

import { PlanFeatureLocked } from "@/components/billing/PlanFeatureLocked";
import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import { loadPlanFeatures } from "@/lib/billing/plan-features";
import { createClient } from "@/lib/supabase/server";
import {
  SettingsPageHeader,
  settingsCard,
} from "../_components/SettingsPageHeader";
import { MemorySettingsForm } from "./_components/MemorySettingsForm";

export const metadata: Metadata = {
  title: "Özetler ve hafıza",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function ConversationMemoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/memory");
    throw error;
  }

  const params = await searchParams;
  const client = await createClient();
  const features = await loadPlanFeatures(
    client,
    context.activeMembership.organization_id,
  );
  if (!features.memory)
    return (
      <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
        <PlanFeatureLocked
          feature="memory"
          description="Uzun konuşmaların özetlenmesi ve izin veren ziyaretçilerin geçmiş bağlamının hatırlanması için hafıza içeren bir plana geçin."
          canUpgrade={hasPermission(
            context.activeMembership.role,
            "organization:update",
          )}
        />
      </PageContainer>
    );
  const { data: sites, error } = await client
    .from("sites")
    .select(
      "id, name, conversation_summaries_enabled, customer_profile_memory_enabled, cross_conversation_personalization_enabled",
    )
    .eq("organization_id", context.activeMembership.organization_id)
    .eq("is_active", true)
    .order("name");
  if (error) throw new Error("conversation_memory_unavailable");
  const requested = typeof params.site === "string" ? params.site : "";
  const site = sites.find((item) => item.id === requested) ?? sites[0] ?? null;
  if (!site) redirect("/app/setup");

  const [{ count: summaryCount }, { count: consentCount }] = await Promise.all([
    client
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", context.activeMembership.organization_id)
      .eq("site_id", site.id)
      .not("summary", "is", null),
    client
      .from("visitor_consents")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", context.activeMembership.organization_id)
      .eq("site_id", site.id)
      .eq("purpose", "conversation_memory")
      .eq("granted", true),
  ]);

  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <SettingsPageHeader
        siteName={site.name}
        title="Özetler ve hafıza"
        description="Temsilcinizin uzun konuşmaları özetlemesini ve izin veren ziyaretçilere geçmiş bağlamıyla daha tutarlı yanıt vermesini yönetin."
        sites={sites}
        activeSiteId={site.id}
        basePath="/app/memory"
      />

      {params.saved === "1" ? (
        <p
          role="status"
          className="mb-5 rounded-xl border border-mint bg-mint-soft px-4 py-3 text-mint-ink"
        >
          Özet ve hafıza ayarları kaydedildi.
        </p>
      ) : null}
      {typeof params.error === "string" ? (
        <p
          role="alert"
          className="mb-5 rounded-xl border border-rose-ink bg-rose-soft px-4 py-3 text-rose-ink"
        >
          Ayarlar kaydedilemedi. Tekrar deneyin.
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_22rem]">
        <MemorySettingsForm
          key={site.id}
          siteId={site.id}
          canEdit={hasPermission(context.activeMembership.role, "agent:manage")}
          initial={{
            summaries: site.conversation_summaries_enabled,
            profileMemory: site.customer_profile_memory_enabled,
            crossConversation: site.cross_conversation_personalization_enabled,
          }}
        />

        <aside className="space-y-5">
          <section className={`${settingsCard} p-5`}>
            <span className="bg-cael-soft text-cael-ink grid size-11 place-items-center rounded-xl">
              <BrainCircuit aria-hidden="true" className="size-5" />
            </span>
            <h2 className="mt-5 text-xl font-semibold">
              Mevcut sistemle çalışır
            </h2>
            <ul className="text-body mt-4 space-y-3 text-sm">
              {[
                "Kaynak konuşma ve tarih bilgisi",
                "Açık rıza kontrolü",
                "Site ve müşteri izolasyonu",
                "Konuşmalar arası güvenli bağlam",
              ].map((item) => (
                <li key={item} className="flex gap-2">
                  <Check
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-mint-ink"
                  />
                  {item}
                </li>
              ))}
            </ul>
            <dl className="border-line mt-5 grid grid-cols-2 gap-3 border-t pt-5">
              <div>
                <dt className="text-body text-xs">Kayıtlı özet</dt>
                <dd className="mt-1 text-xl font-semibold">
                  {summaryCount ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-body text-xs">İzin kaydı</dt>
                <dd className="mt-1 text-xl font-semibold">
                  {consentCount ?? "—"}
                </dd>
              </div>
            </dl>
          </section>

          <section className={`${settingsCard} p-5`}>
            <ShieldCheck aria-hidden="true" className="text-cael-ink size-5" />
            <h2 className="mt-3 font-semibold">Saklama ve silme</h2>
            <p className="text-body mt-2 text-sm leading-6">
              Hafıza, konuşmanın ve müşteri bağlamının mevcut saklama
              politikasına uyar. Veri sahibi talepleri özetleri de kapsar.
            </p>
            <Link
              href="/app/privacy"
              className="focus-ring mt-4 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
            >
              Gizlilik ayarlarını aç
            </Link>
          </section>
        </aside>
      </div>
    </PageContainer>
  );
}
