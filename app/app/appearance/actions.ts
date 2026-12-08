"use server";

import { revalidatePath } from "next/cache";

import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import { parseAppearanceForm } from "@/lib/workspace/widget-appearance";

export type AppearanceFormState = {
  error: string | null;
  /** Set after a save, so the page can say it without reloading. */
  savedAt: string | null;
};

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Saves the widget look. The database checks the role and every limit again. */
export async function saveAppearance(
  _state: AppearanceFormState,
  form: FormData,
): Promise<AppearanceFormState> {
  try {
    await requireAuthorization("agent:manage");
  } catch (error) {
    if (error instanceof AuthorizationError)
      return { error: "Görünümü düzenleme yetkiniz yok.", savedAt: null };
    throw error;
  }
  const siteId = String(form.get("siteId") ?? "");
  if (!uuid.test(siteId)) return { error: "Site bulunamadı.", savedAt: null };
  const parsed = parseAppearanceForm(form);
  if (!parsed.ok) return { error: parsed.error, savedAt: null };
  const look = parsed.value;

  const client = await createClient();
  const { error } = await client.rpc("save_widget_appearance", {
    p_site_id: siteId,
    p_accent_color: look.accent,
    p_widget_position: look.position,
    p_subtitle: look.subtitle,
    p_starters: look.starters,
    p_launcher_label: look.launcherLabel,
    p_offset_x: look.offsetX,
    p_offset_y: look.offsetY,
  });
  if (error)
    return {
      error:
        error.code === "42501"
          ? "Görünümü düzenleme yetkiniz yok."
          : "Görünüm kaydedilemedi. Tekrar deneyin.",
      savedAt: null,
    };
  revalidatePath("/app/appearance");
  return { error: null, savedAt: new Date().toISOString() };
}
