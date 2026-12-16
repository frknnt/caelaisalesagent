/**
 * Reply credits (F08). One credit is a reply of the default model; a model's
 * multiplier comes from the authoritative rate catalog, never from here.
 *
 * `canReply` runs before any provider call: false means the model is not
 * called and the turn hands off. `charge` runs once an answer is accepted and
 * before any side effect: false means the answer is dropped and the turn hands
 * off. Both throw on a read failure, and the loop treats that as "no".
 */
export type ReplyCreditCheck =
  | { allowed: true; credits: number }
  | {
      allowed: false;
      reason: "unknown_model" | "insufficient" | "inactive";
    };

export type ReplyCreditCharge =
  | { charged: true; credits: number }
  | {
      charged: false;
      reason:
        "unknown_model" | "rejected" | "inactive" | "not_found" | "unexpected";
    };

export interface ReplyCredits {
  canReply(organizationId: string, model: string): Promise<ReplyCreditCheck>;
  charge(replyId: string, model: string): Promise<ReplyCreditCharge>;
}

/** In-memory credits for tests and demos: same rules as the database. */
export function createMemoryReplyCredits(input: {
  rates: Record<string, number>;
  limit: number | null;
  used?: number;
}) {
  let used = input.used ?? 0;
  const charged = new Map<string, number>();
  const credits: ReplyCredits = {
    async canReply(_organizationId, model) {
      const rate = input.rates[model];
      if (!rate) return { allowed: false, reason: "unknown_model" };
      if (input.limit !== null && used + rate > input.limit)
        return { allowed: false, reason: "insufficient" };
      return { allowed: true, credits: rate };
    },
    async charge(replyId, model) {
      const rate = input.rates[model];
      if (!rate) return { charged: false, reason: "unknown_model" };
      if (charged.has(replyId)) return { charged: true, credits: rate };
      if (input.limit !== null && used + rate > input.limit)
        return { charged: false, reason: "rejected" };
      used += rate;
      charged.set(replyId, rate);
      return { charged: true, credits: rate };
    },
  };
  return {
    credits,
    used: () => used,
  };
}
