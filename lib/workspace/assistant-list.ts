import type { AgentStatus } from "./assistant-hub";
import type { AssistantLine } from "./assistant-line";

/**
 * "Temsilcilerim" on the workspace overview. One assistant is one site and
 * the agent on it. The plan decides how many there may be; this module only
 * reads the billing meters. The database triggers on sites and agents stay
 * the authority and refuse a create beyond the limit on their own.
 */
export type AssistantCard = {
  siteId: string;
  name: string;
  siteName: string;
  line: AssistantLine | null;
  status: AgentStatus;
  model: string | null;
  updatedAt: string;
  /** null when the count could not be read; never shown as 0. */
  conversations: number | null;
  approvedSources: number | null;
};

export type SlotMeter = {
  metric: "agent" | "site" | "message";
  used: number;
  limit: number | null;
};

export type AssistantSlots = {
  /** Assistants the plan allows; null when unlimited or unknown. */
  limit: number | null;
  /** Assistants that can still be added; null when unlimited or unknown. */
  remaining: number | null;
  reached: boolean;
};

/**
 * A new assistant needs a new site and a new agent, so the tighter of the two
 * plan meters decides. Without billing data nothing is claimed: the create
 * path stays open and the database answers.
 */
export function assistantSlots(meters: SlotMeter[] | null): AssistantSlots {
  let limit: number | null = null;
  let remaining: number | null = null;
  for (const meter of meters ?? []) {
    if (meter.metric === "message" || meter.limit === null) continue;
    const left = Math.max(0, meter.limit - meter.used);
    limit = limit === null ? meter.limit : Math.min(limit, meter.limit);
    remaining = remaining === null ? left : Math.min(remaining, left);
  }
  return { limit, remaining, reached: remaining !== null && remaining <= 0 };
}
