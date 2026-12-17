"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Creates a new production key for one site. Older keys stay as they are, so
 * an embed that still works keeps working. create_site_key itself allows only
 * the owner or an admin of the site's tenant.
 */
export async function rotateWidgetKey(form: FormData) {
  const context = await requireAuthorization("organization:update");
  const siteId = String(form.get("siteId") ?? "");
  if (!uuid.test(siteId)) redirect("/app/deploy?error=KEY_ROTATION_FAILED");
  const client = await createClient();
  const { data: site } = await client
    .from("sites")
    .select("id")
    .eq("id", siteId)
    .eq("organization_id", context.activeMembership.organization_id)
    .maybeSingle();
  if (!site) redirect("/app/deploy?error=KEY_ROTATION_FAILED");
  const { error } = await client.rpc("create_site_key", {
    p_site_id: siteId,
    p_environment: "production",
  });
  if (error)
    redirect(
      `/app/deploy?site=${siteId}&error=${
        error.message === "too_many_active_keys"
          ? "TOO_MANY_KEYS"
          : "KEY_ROTATION_FAILED"
      }`,
    );
  revalidatePath("/app", "layout");
  redirect(`/app/deploy?site=${siteId}&notice=key-rotated`);
}
