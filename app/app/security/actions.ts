"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import { parseFilterForm } from "@/lib/widget/security-filters";

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const text = (form: FormData, key: string) => String(form.get(key) ?? "");

export async function saveSecurityFilters(formData: FormData) {
  const context = await requireAuthorization("agent:manage");
  const siteId = text(formData, "siteId").trim();
  if (!uuid.test(siteId)) redirect("/app/security?error=invalid");
  const parsed = parseFilterForm({
    ips: text(formData, "ips"),
    countries: text(formData, "countries"),
    topics: text(formData, "topics"),
    spamEnabled: formData.get("spamEnabled") === "on",
    maxLinks: text(formData, "maxLinks"),
    maxChars: text(formData, "maxChars"),
  });
  if (!parsed.ok)
    redirect(`/app/security?site=${siteId}&error=${parsed.field}`);

  const { value } = parsed;
  const client = await createClient();
  // RLS decides: only this tenant's editors, admins and owners may write.
  const { error } = await client.from("site_security_filters").upsert(
    {
      site_id: siteId,
      organization_id: context.activeMembership.organization_id,
      blocked_ips: value.blockedIps,
      blocked_countries: value.blockedCountries,
      blocked_topics: value.blockedTopics,
      spam_filter_enabled: value.spamFilterEnabled,
      spam_max_links: value.spamMaxLinks,
      spam_max_chars: value.spamMaxChars,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "site_id" },
  );
  if (error) redirect(`/app/security?site=${siteId}&error=save`);
  revalidatePath("/app/security");
  redirect(`/app/security?site=${siteId}&saved=1`);
}
