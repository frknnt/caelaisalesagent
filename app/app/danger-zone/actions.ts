"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAuthorization } from "@/lib/auth/guard";
import { createLogger } from "@/lib/observability/logger";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type PurgeState = {
  status: "idle" | "success" | "error";
  message: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const logger = createLogger();

export async function purgeConversationsAction(
  _state: PurgeState,
  form: FormData,
): Promise<PurgeState> {
  const context = await requireAuthorization("privacy:manage");
  if (context.activeMembership.role !== "owner")
    return { status: "error", message: "Yalnız sahip toplu silme yapabilir." };
  const siteId = String(form.get("siteId") ?? "");
  const confirmation = String(form.get("confirmation") ?? "");
  if (!UUID.test(siteId))
    return { status: "error", message: "Site bulunamadı." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("purge_site_conversations", {
    p_site_id: siteId,
    p_confirmation: confirmation,
  });
  if (error)
    return {
      status: "error",
      message:
        error.message === "confirmation_mismatch"
          ? "Site adı eşleşmedi. Hiçbir şey silinmedi."
          : error.message === "permission_denied"
            ? "Bu işlem için yetkiniz yok."
            : "Silme tamamlanamadı. Hiçbir şey silinmedi.",
    };
  const counts = (data ?? {}) as Record<string, number>;
  revalidatePath("/app/danger-zone");
  return {
    status: "success",
    message: `${counts.conversations ?? 0} konuşma, ${counts.messages ?? 0} mesaj ve ${counts.lead_qualifications ?? 0} potansiyel müşteri kaydı kalıcı olarak silindi.`,
  };
}

export async function deleteSiteAction(
  _state: PurgeState,
  form: FormData,
): Promise<PurgeState> {
  const context = await requireAuthorization("privacy:manage");
  if (context.activeMembership.role !== "owner")
    return { status: "error", message: "Yalnız sahip temsilci silebilir." };
  const siteId = String(form.get("siteId") ?? "");
  const confirmation = String(form.get("confirmation") ?? "");
  if (!UUID.test(siteId))
    return { status: "error", message: "Temsilci bulunamadı." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("delete_site", {
    p_site_id: siteId,
    p_confirmation: confirmation,
  });
  if (error)
    return {
      status: "error",
      message:
        error.message === "confirmation_mismatch"
          ? "Site adı eşleşmedi. Hiçbir şey silinmedi."
          : error.message === "permission_denied"
            ? "Bu işlem için yetkiniz yok."
            : "Silme tamamlanamadı. Hiçbir şey silinmedi.",
    };
  await removeStoredFiles(data);
  revalidatePath("/app", "layout");
  redirect("/app");
}

/** The database rows are already gone; a leftover file is only logged. */
async function removeStoredFiles(result: unknown) {
  const files =
    (result as { files?: { bucket: string; path: string }[] } | null)?.files ??
    [];
  if (files.length === 0) return;
  try {
    const storage = createAdminClient().storage;
    for (const bucket of new Set(files.map((file) => file.bucket))) {
      const { error } = await storage
        .from(bucket)
        .remove(
          files.filter((file) => file.bucket === bucket).map((f) => f.path),
        );
      if (error) logger.error("site.file_cleanup_failed", error, { bucket });
    }
  } catch (error) {
    logger.error("site.file_cleanup_failed", error);
  }
}
