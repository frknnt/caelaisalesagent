import "server-only";

import type { Json } from "@/db/database.types";
import { loadPlanFeatures } from "@/lib/billing/plan-features";
import { createAdminClient } from "@/lib/supabase/admin";

const SAFE_PROFILE_KEY =
  /(intent|interest|service|product|goal|preference|need|sector|industry|company|timeline|budget|language|locale|niyet|ilgi|hizmet|ürün|urun|hedef|tercih|ihtiyaç|ihtiyac|sektör|sektor|şirket|sirket|zaman|bütçe|butce|dil)/i;

const clean = (value: string, max = 240) =>
  value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

function profileFacts(value: Json, path = "", depth = 0): string[] {
  if (depth > 3 || value === null) return [];
  if (Array.isArray(value)) {
    if (!SAFE_PROFILE_KEY.test(path)) return [];
    const items = value
      .filter((item): item is string | number | boolean =>
        ["string", "number", "boolean"].includes(typeof item),
      )
      .map(String)
      .map((item) => clean(item, 100))
      .filter(Boolean)
      .slice(0, 5);
    return items.length ? [`${path}: ${items.join(", ")}`] : [];
  }
  if (typeof value === "object") {
    return Object.entries(value).flatMap(([key, item]) =>
      profileFacts(item as Json, path ? `${path}.${key}` : key, depth + 1),
    );
  }
  if (!path || !SAFE_PROFILE_KEY.test(path)) return [];
  const text = clean(String(value));
  return text ? [`${path}: ${text}`] : [];
}

export async function loadConversationMemory(input: {
  organizationId: string;
  siteId: string;
  widgetSessionId: string;
  currentConversationId: string | null;
}): Promise<string | null> {
  const client = createAdminClient();
  const features = await loadPlanFeatures(client, input.organizationId);
  if (!features.memory) return null;
  const { data: site, error: siteError } = await client
    .from("sites")
    .select(
      "conversation_summaries_enabled, customer_profile_memory_enabled, cross_conversation_personalization_enabled",
    )
    .eq("organization_id", input.organizationId)
    .eq("id", input.siteId)
    .maybeSingle();
  if (siteError || !site?.cross_conversation_personalization_enabled)
    return null;

  const { data: link, error: linkError } = await client
    .from("visitor_sessions")
    .select("visitor_id")
    .eq("organization_id", input.organizationId)
    .eq("site_id", input.siteId)
    .eq("widget_session_id", input.widgetSessionId)
    .maybeSingle();
  if (linkError || !link) return null;

  const { data: visitor, error: visitorError } = await client
    .from("visitor_identities")
    .select("memory_consent_at")
    .eq("organization_id", input.organizationId)
    .eq("site_id", input.siteId)
    .eq("id", link.visitor_id)
    .maybeSingle();
  if (visitorError || !visitor?.memory_consent_at) return null;

  let query = client
    .from("conversations")
    .select("id, summary, lead_context, last_message_at")
    .eq("organization_id", input.organizationId)
    .eq("site_id", input.siteId)
    .eq("visitor_id", link.visitor_id)
    .order("last_message_at", { ascending: false })
    .limit(5);
  if (input.currentConversationId)
    query = query.neq("id", input.currentConversationId);
  const { data: conversations, error: conversationsError } = await query;
  if (conversationsError || !conversations?.length) return null;

  const lines: string[] = [];
  for (const conversation of conversations) {
    const date = conversation.last_message_at.slice(0, 10);
    if (site.customer_profile_memory_enabled) {
      for (const fact of profileFacts(conversation.lead_context).slice(0, 8)) {
        lines.push(`[${date} · ${conversation.id}] Profil: ${fact}`);
      }
    }
    if (site.conversation_summaries_enabled && conversation.summary) {
      lines.push(
        `[${date} · ${conversation.id}] Önceki konuşma: ${clean(conversation.summary, 700)}`,
      );
    }
    if (lines.join("\n").length >= 2_400) break;
  }
  const memory = lines.join("\n").slice(0, 2_400);
  return memory || null;
}
