import "server-only";

import type {
  ReplyCreditCharge,
  ReplyCreditCheck,
  ReplyCredits,
} from "@/lib/agent/credits";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Reply credits from the usage ledger. The database owns the multiplier, the
 * limit and the row lock; errors throw so the turn fails closed.
 */
export const supabaseReplyCredits: ReplyCredits = {
  async canReply(organizationId, model): Promise<ReplyCreditCheck> {
    const { data, error } = await createAdminClient().rpc(
      "reply_credit_check",
      { p_organization_id: organizationId, p_model: model },
    );
    if (error) throw new Error("CREDITS_UNAVAILABLE");
    const row = data?.[0];
    if (row?.allowed && typeof row.credits === "number")
      return { allowed: true, credits: row.credits };
    const reason = row?.reason;
    return {
      allowed: false,
      reason:
        reason === "unknown_model" || reason === "inactive"
          ? reason
          : "insufficient",
    };
  },
  async charge(replyId, model): Promise<ReplyCreditCharge> {
    const { data, error } = await createAdminClient().rpc(
      "consume_reply_credits",
      { p_reply_id: replyId, p_model: model },
    );
    if (error) throw new Error("CREDITS_UNAVAILABLE");
    const row = data?.[0];
    switch (row?.outcome) {
      case "consumed":
      case "duplicate":
        return { charged: true, credits: Number(row.credits ?? 0) };
      case "unknown_model":
      case "rejected":
      case "inactive":
      case "not_found":
        return { charged: false, reason: row.outcome };
      default:
        return { charged: false, reason: "unexpected" };
    }
  },
};
