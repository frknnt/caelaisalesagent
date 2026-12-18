"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { Json } from "@/db/database.types";
import {
  normalizeLiveChatSchedule,
  validTimeZone,
} from "@/lib/live-chat/settings";
import { requireAuthorization } from "@/lib/auth/guard";
import {
  isPlanFeatureLockedMessage,
  loadPlanFeatures,
} from "@/lib/billing/plan-features";
import { createClient } from "@/lib/supabase/server";

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const value = (form: FormData, key: string) =>
  String(form.get(key) ?? "").trim();

export async function saveLiveChatSettings(formData: FormData) {
  const context = await requireAuthorization("agent:manage");
  const siteId = value(formData, "siteId");
  const timeZone = value(formData, "timeZone");
  const onlineMessage = value(formData, "onlineMessage");
  const offlineMessage = value(formData, "offlineMessage");
  if (
    !uuid.test(siteId) ||
    !validTimeZone(timeZone) ||
    onlineMessage.length < 10 ||
    onlineMessage.length > 500 ||
    offlineMessage.length < 10 ||
    offlineMessage.length > 500
  )
    redirect(`/app/live-chat?site=${siteId}&error=invalid`);

  const schedule = normalizeLiveChatSchedule(
    Array.from({ length: 7 }, (_, day) => ({
      day,
      enabled: formData.get(`day_${day}_enabled`) === "on",
      start: value(formData, `day_${day}_start`),
      end: value(formData, `day_${day}_end`),
    })),
  );
  const client = await createClient();
  const features = await loadPlanFeatures(
    client,
    context.activeMembership.organization_id,
  );
  if (!features.live_chat) redirect("/app/live-chat?error=plan_locked");
  const { error } = await client
    .from("sites")
    .update({
      live_chat_enabled: formData.get("enabled") === "on",
      live_chat_time_zone: timeZone,
      live_chat_schedule: schedule as unknown as NonNullable<Json>,
      live_chat_online_message: onlineMessage,
      live_chat_offline_message: offlineMessage,
      updated_at: new Date().toISOString(),
    })
    .eq("id", siteId)
    .eq("organization_id", context.activeMembership.organization_id);
  if (error)
    redirect(
      `/app/live-chat?site=${siteId}&error=${isPlanFeatureLockedMessage(error.message) ? "plan_locked" : "save"}`,
    );
  revalidatePath("/app/live-chat");
  revalidatePath("/widget/v1/frame");
  redirect(`/app/live-chat?site=${siteId}&saved=1`);
}
