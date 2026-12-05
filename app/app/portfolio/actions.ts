"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";

export async function cloneTemplateAction(formData: FormData) {
  const templateId = String(formData.get("templateId") ?? "");
  const organizationId = String(formData.get("organizationId") ?? "");
  const siteName = String(formData.get("siteName") ?? "").trim();
  if (
    !templateId ||
    !organizationId ||
    siteName.length < 2 ||
    siteName.length > 120
  ) {
    throw new Error(
      "Choose a client and enter a site name between 2 and 120 characters.",
    );
  }
  const client = await createClient();
  const { error } = await client.rpc("clone_workspace_template", {
    p_template_id: templateId,
    p_organization_id: organizationId,
    p_site_name: siteName,
    p_public_name: siteName,
  });
  if (error)
    throw new Error("The workspace could not be cloned for this client.");
  revalidatePath("/app/portfolio");
}
