"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAuthorization } from "@/lib/auth/guard";
import {
  isPlanFeatureLockedMessage,
  loadPlanFeatures,
} from "@/lib/billing/plan-features";
import { createClient } from "@/lib/supabase/server";

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function saveConversationMemorySettings(formData: FormData) {
  const context = await requireAuthorization("agent:manage");
  const siteId = String(formData.get("siteId") ?? "").trim();
  if (!uuid.test(siteId)) redirect("/app/memory?error=invalid");

  const profileMemory = formData.get("profileMemory") === "on";
  const crossConversation =
    profileMemory && formData.get("crossConversation") === "on";
  const client = await createClient();
  const features = await loadPlanFeatures(
    client,
    context.activeMembership.organization_id,
  );
  if (!features.memory) redirect("/app/memory?error=plan_locked");
  const { error } = await client
    .from("sites")
    .update({
      conversation_summaries_enabled: formData.get("summaries") === "on",
      customer_profile_memory_enabled: profileMemory,
      cross_conversation_personalization_enabled: crossConversation,
      updated_at: new Date().toISOString(),
    })
    .eq("id", siteId)
    .eq("organization_id", context.activeMembership.organization_id);
  if (error)
    redirect(
      `/app/memory?site=${siteId}&error=${isPlanFeatureLockedMessage(error.message) ? "plan_locked" : "save"}`,
    );

  revalidatePath("/app/memory");
  redirect(`/app/memory?site=${siteId}&saved=1`);
}
