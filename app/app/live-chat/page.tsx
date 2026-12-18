import type { Metadata } from "next";
import { Headphones, Inbox, UsersRound } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PlanFeatureLocked } from "@/components/billing/PlanFeatureLocked";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import { loadPlanFeatures } from "@/lib/billing/plan-features";
import {
  dayLabels,
  defaultLiveChatSettings,
  isLiveChatAvailable,
  normalizeLiveChatSchedule,
} from "@/lib/live-chat/settings";
import { createClient } from "@/lib/supabase/server";

import {
  SettingsPageHeader,
  settingsCard,
  settingsField,
  settingsPill,
} from "../_components/SettingsPageHeader";
import { saveLiveChatSettings } from "./actions";

export const metadata: Metadata = {
  title: "Canlı sohbet",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function LiveChatPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/live-chat");
    throw error;
  }
  const params = await searchParams;
  const client = await createClient();
  const features = await loadPlanFeatures(
    client,
    context.activeMembership.organization_id,
  );
  if (!features.live_chat)
    return (
      <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
        <PlanFeatureLocked
          feature="live_chat"
          description="Ziyaretçileri gerçek zamanlı olarak ekibinize bağlamak için canlı sohbet içeren bir plana geçin. İnsana devretme bağlantısı ve kredi bitince devir bu planda da çalışır."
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
      "id, name, live_chat_enabled, live_chat_time_zone, live_chat_schedule, live_chat_online_message, live_chat_offline_message",
    )
    .eq("organization_id", context.activeMembership.organization_id)
    .eq("is_active", true)
    .order("name");
  if (error) throw new Error("live_chat_unavailable");
  const requested = typeof params.site === "string" ? params.site : "";
  const site = sites.find((item) => item.id === requested) ?? sites[0] ?? null;
  if (!site) redirect("/app/setup");
  const settings = {
    enabled: site.live_chat_enabled,
    timeZone: site.live_chat_time_zone || defaultLiveChatSettings.timeZone,
    schedule: normalizeLiveChatSchedule(site.live_chat_schedule),
    onlineMessage:
      site.live_chat_online_message || defaultLiveChatSettings.onlineMessage,
    offlineMessage:
      site.live_chat_offline_message || defaultLiveChatSettings.offlineMessage,
  };
  const available = isLiveChatAvailable(settings);
  const canManage = hasPermission(
    context.activeMembership.role,
    "agent:manage",
  );

  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <SettingsPageHeader
        siteName={site.name}
        title="Canlı sohbet"
        description="Ziyaretçileri gerçek bir ekip üyesine bağlayın. Talep geldiğinde konuşma Gelen kutusuna düşer ve temsilci devralınca AI otomatik olarak susar."
        sites={sites}
        activeSiteId={site.id}
        basePath="/app/live-chat"
        actions={
          <Link
            href="/app/inbox"
            className={`${settingsPill} border-ink bg-night text-white`}
          >
            <Inbox aria-hidden="true" className="size-4" />
            Gelen kutusunu aç
          </Link>
        }
      />

      {params.saved === "1" ? (
        <p
          role="status"
          className="mb-5 rounded-xl border border-mint bg-mint-soft px-4 py-3 text-mint-ink"
        >
          Canlı sohbet ayarları kaydedildi.
        </p>
      ) : null}
      {typeof params.error === "string" ? (
        <p
          role="alert"
          className="mb-5 rounded-xl border border-rose-ink bg-rose-soft px-4 py-3 text-rose-ink"
        >
          Ayarlar kaydedilemedi. Alanları kontrol edip tekrar deneyin.
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_22rem]">
        <form
          action={saveLiveChatSettings}
          className={`${settingsCard} overflow-hidden`}
        >
          <input type="hidden" name="siteId" value={site.id} />
          <fieldset
            disabled={!canManage}
            className="divide-line divide-y disabled:opacity-65"
          >
            <legend className="sr-only">Canlı sohbet ayarları</legend>

            <div className="grid gap-4 p-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:p-6">
              <div>
                <p className="text-sm font-semibold">Canlı sohbet</p>
                <p className="text-body mt-1 text-xs">Planınızda açık.</p>
              </div>
              <label className="border-line flex min-h-14 items-center justify-between gap-4 rounded-xl border px-4">
                <span>
                  <span className="block text-sm font-semibold">
                    Ziyaretçilere göster
                  </span>
                  <span className="text-body block text-xs">
                    İnsan desteği talebini widget’ta açar.
                  </span>
                </span>
                <input
                  type="checkbox"
                  name="enabled"
                  defaultChecked={settings.enabled}
                  className="accent-ink size-5"
                />
              </label>
            </div>

            <div className="grid gap-4 p-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:p-6">
              <div>
                <p className="text-sm font-semibold">Müsaitlik planı</p>
                <p className="text-body mt-1 text-xs">
                  Saatler site bazında uygulanır.
                </p>
              </div>
              <div className="min-w-0">
                <label className="grid gap-1 text-sm font-semibold">
                  Saat dilimi
                  <select
                    name="timeZone"
                    defaultValue={settings.timeZone}
                    className={settingsField}
                  >
                    <option value="Europe/Istanbul">İstanbul (UTC+3)</option>
                    <option value="Europe/London">Londra</option>
                    <option value="Europe/Berlin">Berlin</option>
                    <option value="America/New_York">New York</option>
                    <option value="America/Los_Angeles">Los Angeles</option>
                  </select>
                </label>
                <div className="mt-5 space-y-3">
                  {settings.schedule.map((day) => (
                    <div
                      key={day.day}
                      className="border-line grid gap-3 rounded-xl border p-3 sm:grid-cols-[8rem_1fr_1fr] sm:items-center"
                    >
                      <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                        <input
                          type="checkbox"
                          name={`day_${day.day}_enabled`}
                          defaultChecked={day.enabled}
                          className="accent-ink size-4"
                        />
                        {dayLabels[day.day]}
                      </label>
                      <label className="text-body text-xs">
                        Başlangıç
                        <input
                          type="time"
                          name={`day_${day.day}_start`}
                          defaultValue={day.start}
                          className={settingsField}
                        />
                      </label>
                      <label className="text-body text-xs">
                        Bitiş
                        <input
                          type="time"
                          name={`day_${day.day}_end`}
                          defaultValue={day.end}
                          className={settingsField}
                        />
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid gap-4 p-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:p-6">
              <p className="text-sm font-semibold">Ziyaretçi mesajları</p>
              <div className="grid gap-4">
                <label className="text-sm font-semibold">
                  Ekip çevrimiçiyken
                  <textarea
                    name="onlineMessage"
                    minLength={10}
                    maxLength={500}
                    required
                    defaultValue={settings.onlineMessage}
                    className={`${settingsField} min-h-24 resize-y`}
                  />
                </label>
                <label className="text-sm font-semibold">
                  Ekip çevrimdışıyken
                  <textarea
                    name="offlineMessage"
                    minLength={10}
                    maxLength={500}
                    required
                    defaultValue={settings.offlineMessage}
                    className={`${settingsField} min-h-24 resize-y`}
                  />
                </label>
              </div>
            </div>

            {canManage ? (
              <div className="flex justify-end p-5 sm:p-6">
                <SubmitButton
                  label="Canlı sohbeti kaydet"
                  pendingLabel="Kaydediliyor…"
                  className="rounded-full sm:min-w-0"
                />
              </div>
            ) : null}
          </fieldset>
        </form>

        <aside className="space-y-5">
          <section className={`${settingsCard} p-5`}>
            <div className="flex items-center justify-between gap-3">
              <span className="bg-cael-soft text-cael-ink grid size-11 place-items-center rounded-xl">
                <Headphones aria-hidden="true" className="size-5" />
              </span>
              <span
                className={
                  available
                    ? "rounded-full bg-mint-soft px-3 py-1 text-xs font-semibold text-mint-ink"
                    : "rounded-full bg-mist px-3 py-1 text-xs font-semibold text-body"
                }
              >
                {available ? "Şu anda çevrimiçi" : "Şu anda çevrimdışı"}
              </span>
            </div>
            <h2 className="mt-5 text-xl font-semibold">
              Mevcut sistemle hazır
            </h2>
            <ul className="text-body mt-4 space-y-3 text-sm">
              <li>✓ Gerçek zamanlı ziyaretçi mesajları</li>
              <li>✓ Temsilci devralınca AI’ın susması</li>
              <li>✓ Ekip kuyruğu ve SLA takibi</li>
              <li>✓ Konuşmadan potansiyel müşteri bağlamı</li>
            </ul>
          </section>
          <section className={`${settingsCard} p-5`}>
            <UsersRound aria-hidden="true" className="text-cael-ink size-5" />
            <h2 className="mt-3 font-semibold">Kimler yanıtlayabilir?</h2>
            <p className="text-body mt-2 text-sm">
              Sahip, yönetici ve satış rolündeki ekip üyeleri konuşmaları
              devralabilir.
            </p>
            <Link
              href="/app/team"
              className="focus-ring mt-4 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
            >
              Ekibi yönet
            </Link>
          </section>
        </aside>
      </div>
    </PageContainer>
  );
}
