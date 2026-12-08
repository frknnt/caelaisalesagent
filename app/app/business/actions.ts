"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import {
  isAssistantLine,
  lineDefinitions,
  type AssistantLine,
} from "@/lib/workspace/assistant-line";

export type ChooseLineState = {
  status: "idle" | "saved" | "error";
  message: string;
  line?: AssistantLine;
};

export async function chooseAssistantLine(
  _state: ChooseLineState,
  form: FormData,
): Promise<ChooseLineState> {
  const line = form.get("line");
  if (!isAssistantLine(line))
    return { status: "error", message: "Geçerli bir seçim yapın." };

  let organizationId: string;
  try {
    const context = await requireAuthorization("organization:update");
    organizationId = context.activeMembership.organization_id;
  } catch (error) {
    if (error instanceof AuthorizationError)
      return {
        status: "error",
        message:
          "Bu seçimi yalnız çalışma alanı sahibi veya yöneticisi yapabilir.",
      };
    throw error;
  }

  const client = await createClient();
  const { error } = await client.rpc("set_assistant_line", {
    p_organization_id: organizationId,
    p_line: line,
  });
  if (error)
    return {
      status: "error",
      message:
        "Seçiminiz kaydedilemedi. Hiçbir şey değiştirilmedi; tekrar deneyin.",
    };

  revalidatePath("/app", "layout");
  // The first-visit dialog goes on to the plans of the chosen line. Only this
  // fixed destination is accepted.
  if (form.get("next") === "/app/plans") redirect("/app/plans");
  return {
    status: "saved",
    message: `${lineDefinitions[line].label} seçildi. Paneliniz buna göre düzenlendi.`,
    line,
  };
}
