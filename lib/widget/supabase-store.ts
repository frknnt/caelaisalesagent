import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { loadPublishedAgentSettings } from "@/lib/agent-settings/repository";
import { loadPlanFeatures } from "@/lib/billing/plan-features";
import {
  defaultLiveChatSettings,
  isLiveChatAvailable,
  normalizeLiveChatSchedule,
  type LiveChatSettings,
} from "@/lib/live-chat/settings";

import {
  cleanStarters,
  defaultLook,
  type LauncherLook,
} from "@/widget/appearance";

import { filtersFromRow } from "./security-filters";
import type { Refusal, WidgetStore } from "./store";
import { loadPublicRules } from "./supabase-context-store";

/** Carries the Postgres error code only. Messages can quote row values. */
class WidgetStoreError extends Error {
  constructor(readonly code: string) {
    super("WIDGET_STORE_FAILED");
    this.name = "WidgetStoreError";
  }
}

interface OutcomeRow {
  outcome: string;
  retry_after: number;
}

function readRow<Row extends OutcomeRow>(result: {
  data: Row[] | null;
  error: { code: string } | null;
}): Row {
  if (result.error) throw new WidgetStoreError(result.error.code);
  const row = result.data?.[0];
  if (!row) throw new WidgetStoreError("NO_ROW");
  return row;
}

/** Anything that is not a known answer is a refusal. */
function refusal(row: OutcomeRow): Refusal {
  return row.outcome === "rate_limited"
    ? { outcome: "rate_limited", retryAfter: Math.max(1, row.retry_after) }
    : { outcome: "denied" };
}

/**
 * The generated types mark function parameters and columns as non-null; null is
 * a real value for the client hash and the handoff address.
 */
const nullable = (value: string | null) => value as string;

const lookColumns =
  "organization_id, widget_subtitle, widget_starters, widget_launcher_label, widget_offset_x, widget_offset_y, live_chat_enabled, live_chat_time_zone, live_chat_schedule, live_chat_online_message, live_chat_offline_message";

/** The site's appearance columns, read after the key check allowed it. */
async function loadLook(siteId: string, knownOrganizationId?: string) {
  const admin = createAdminClient();
  const read = async () =>
    (
      await admin
        .from("sites")
        .select(lookColumns)
        .eq("id", siteId)
        .maybeSingle()
    ).data;
  // With the organization known the plan flags do not wait for the site row.
  const [data, known] = await Promise.all([
    read(),
    knownOrganizationId
      ? loadPlanFeatures(admin, knownOrganizationId)
      : Promise.resolve(null),
  ]);
  if (!data) return data;
  const features =
    known ?? (await loadPlanFeatures(admin, data.organization_id));
  return {
    ...data,
    live_chat_enabled: data.live_chat_enabled && features.live_chat,
  };
}

type Look = NonNullable<Awaited<ReturnType<typeof loadLook>>>;

function launcherLook(look: Look | null): LauncherLook {
  if (!look) return defaultLook;
  return {
    label: look.widget_launcher_label ?? "",
    x: look.widget_offset_x ?? 0,
    y: look.widget_offset_y ?? 0,
  };
}

function liveChatSettings(look: Look | null) {
  const settings: LiveChatSettings = {
    enabled: look?.live_chat_enabled ?? defaultLiveChatSettings.enabled,
    timeZone: look?.live_chat_time_zone ?? defaultLiveChatSettings.timeZone,
    schedule: normalizeLiveChatSchedule(look?.live_chat_schedule),
    onlineMessage:
      look?.live_chat_online_message ?? defaultLiveChatSettings.onlineMessage,
    offlineMessage:
      look?.live_chat_offline_message ?? defaultLiveChatSettings.offlineMessage,
  };
  return { ...settings, available: isLiveChatAvailable(settings) };
}

export const supabaseWidgetStore: WidgetStore = {
  async bootstrap({ publicKey, hostname, clientHash }) {
    const row = readRow(
      await createAdminClient().rpc("widget_bootstrap", {
        p_public_key: publicKey,
        p_hostname: hostname,
        p_client_hash: nullable(clientHash),
      }),
    );
    if (row.outcome !== "allowed") return refusal(row);
    const [published, look] = await Promise.all([
      loadPublishedAgentSettings(row.organization_id, row.site_id),
      loadLook(row.site_id, row.organization_id),
    ]);
    return {
      outcome: "allowed",
      site: {
        organizationId: row.organization_id,
        siteId: row.site_id,
        siteKeyId: row.site_key_id,
        environment: row.environment === "preview" ? "preview" : "production",
        siteName: row.site_name,
        widgetTitle: published?.agentName ?? row.widget_title,
        welcomeMessage: published?.welcomeMessage ?? null,
        locale: row.locale,
        accentColor: row.accent_color,
        look: launcherLook(look),
        position:
          row.widget_position === "bottom-left"
            ? "bottom-left"
            : "bottom-right",
        handoffUrl: row.handoff_url ?? null,
        liveChat: liveChatSettings(look),
        triggers: await loadPublicRules(row.site_id),
      },
    };
  },

  async frame({ siteKeyId, hostname, clientHash }) {
    const row = readRow(
      await createAdminClient().rpc("widget_frame", {
        p_site_key_id: siteKeyId,
        p_hostname: hostname,
        p_client_hash: nullable(clientHash),
      }),
    );
    if (row.outcome !== "allowed") return refusal(row);
    const admin = createAdminClient();
    const site = await loadLook(row.site_id);
    const published = site
      ? await loadPublishedAgentSettings(site.organization_id, row.site_id)
      : null;
    const { data: conversion } = await admin
      .from("conversion_schemas")
      .select("id, name")
      .eq("site_id", row.site_id)
      .not("published_version_id", "is", null)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return {
      outcome: "allowed",
      site: {
        siteId: row.site_id,
        siteName: row.site_name,
        widgetTitle: published?.agentName ?? row.widget_title,
        welcomeMessage: published?.welcomeMessage ?? null,
        locale: row.locale,
        accentColor: row.accent_color,
        handoffUrl: row.handoff_url ?? null,
        liveChat: liveChatSettings(site),
        conversionSchemaId: conversion?.id ?? null,
        conversionSchemaName: conversion?.name ?? null,
        subtitle: site?.widget_subtitle ?? null,
        starters: cleanStarters(site?.widget_starters ?? []),
      },
    };
  },

  async createSession(input) {
    const row = readRow(
      await createAdminClient().rpc("create_widget_session", {
        p_site_key_id: input.siteKeyId,
        p_hostname: input.hostname,
        p_origin: input.origin,
        p_bootstrap_id: input.bootstrapId,
        p_client_hash: nullable(input.clientHash),
        p_ttl_seconds: input.ttlSeconds,
      }),
    );
    if (row.outcome === "replayed") return { outcome: "replayed" };
    if (row.outcome !== "allowed") return refusal(row);
    return {
      outcome: "allowed",
      sessionId: row.session_id,
      expiresAt: new Date(row.expires_at),
    };
  },

  async securityFilters(siteId) {
    const { data, error } = await createAdminClient()
      .from("site_security_filters")
      .select(
        "blocked_ips, blocked_countries, spam_filter_enabled, spam_max_links, spam_max_chars, blocked_topics",
      )
      .eq("site_id", siteId)
      .maybeSingle();
    // Fail closed: an unreadable filter must not open a blocked site.
    if (error) throw new WidgetStoreError(error.code);
    return data ? filtersFromRow(data) : null;
  },

  async recordFilterHit(siteId, reason) {
    const { error } = await createAdminClient().rpc(
      "record_widget_filter_hit",
      {
        p_site_id: siteId,
        p_reason: reason,
      },
    );
    if (error) throw new WidgetStoreError(error.code);
  },

  async checkSession(input) {
    const row = readRow(
      await createAdminClient().rpc("check_widget_session", {
        p_session_id: input.sessionId,
        p_site_key_id: input.siteKeyId,
        p_origin: input.origin,
        p_hostname: input.hostname,
      }),
    );
    if (row.outcome !== "allowed") return refusal(row);
    return {
      outcome: "allowed",
      organizationId: row.organization_id,
      siteId: row.site_id,
      expiresAt: new Date(row.expires_at),
    };
  },
};
