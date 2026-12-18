import type { LauncherLook } from "@/widget/appearance";
import type { TriggerRule } from "@/widget/context";
import type { LiveChatSettings } from "@/lib/live-chat/settings";

import type { FilterReason, SiteSecurityFilters } from "./security-filters";

export type WidgetLiveChat = LiveChatSettings & { available: boolean };

/** What the database decided. Every refusal is the same `denied`. */
export type Refusal =
  { outcome: "denied" } | { outcome: "rate_limited"; retryAfter: number };

export interface WidgetSite {
  siteId: string;
  siteKeyId: string;
  siteName: string;
  widgetTitle: string;
  welcomeMessage: string | null;
  locale: string;
  accentColor: string;
  handoffUrl: string | null;
  liveChat?: WidgetLiveChat;
  conversionSchemaId?: string | null;
  conversionSchemaName?: string | null;
  /** A line under the title. Missing means none. */
  subtitle?: string | null;
  /** The site's own conversation starters. Missing or empty: the defaults. */
  starters?: string[];
}

export interface BootstrapSite extends WidgetSite {
  organizationId: string;
  environment: "production" | "preview";
  position: "bottom-right" | "bottom-left";
  /** Proactive triggers (P2.4). Missing means none. */
  triggers?: TriggerRule[];
  /** Launcher label and offsets. Missing: the round button in the corner. */
  look?: LauncherLook;
}

export type BootstrapResult =
  { outcome: "allowed"; site: BootstrapSite } | Refusal;
export type FrameResult =
  { outcome: "allowed"; site: Omit<WidgetSite, "siteKeyId"> } | Refusal;
export type SessionResult =
  | { outcome: "allowed"; sessionId: string; expiresAt: Date }
  | { outcome: "replayed" }
  | Refusal;
export type SessionCheck =
  | {
      outcome: "allowed";
      organizationId: string;
      siteId: string;
      expiresAt: Date;
    }
  | Refusal;

export interface WidgetStore {
  bootstrap(input: {
    publicKey: string;
    hostname: string;
    clientHash: string | null;
  }): Promise<BootstrapResult>;
  frame(input: {
    siteKeyId: string;
    hostname: string;
    clientHash: string | null;
  }): Promise<FrameResult>;
  createSession(input: {
    siteKeyId: string;
    hostname: string;
    origin: string;
    bootstrapId: string;
    clientHash: string | null;
    ttlSeconds: number;
  }): Promise<SessionResult>;
  checkSession(input: {
    sessionId: string;
    siteKeyId: string;
    origin: string;
    hostname: string;
  }): Promise<SessionCheck>;
  /** The site's filters, or null when it has none. */
  securityFilters(siteId: string): Promise<SiteSecurityFilters | null>;
  /** Counts one filter hit; nothing about the visitor is stored. */
  recordFilterHit(siteId: string, reason: FilterReason): Promise<void>;
}
