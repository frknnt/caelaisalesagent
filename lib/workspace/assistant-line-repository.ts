import "server-only";

import { createClient } from "@/lib/supabase/server";

import { isAssistantLine, type AssistantLine } from "./assistant-line";

export type AssistantLineState =
  | { status: "chosen"; line: AssistantLine }
  | { status: "unset" }
  | { status: "error" };

/** Reads the organization's line through RLS; a failure never blocks the panel. */
export async function loadAssistantLine(
  organizationId: string,
): Promise<AssistantLineState> {
  const client = await createClient();
  const { data, error } = await client
    .from("organizations")
    .select("assistant_line")
    .eq("id", organizationId)
    .maybeSingle();
  if (error || !data) return { status: "error" };
  return isAssistantLine(data.assistant_line)
    ? { status: "chosen", line: data.assistant_line }
    : { status: "unset" };
}
