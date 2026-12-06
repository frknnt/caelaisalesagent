import type { AgentTurnResult } from "@/lib/agent/loop";
import type { ConversationTurn } from "@/lib/agent/prompt";
import { guardCommerceTurn } from "@/lib/commerce/tools";

import type { VoiceResponder } from "./types";

/**
 * Adapts the P1.3 agent turn to a phone call. The same price/stock guard as
 * the widget runs before anything is spoken, and any agent handoff becomes a
 * transfer to a human.
 */
export function createAgentVoiceResponder(
  runTurn: (input: {
    history: readonly ConversationTurn[];
    signal: AbortSignal;
  }) => Promise<AgentTurnResult>,
): VoiceResponder {
  return async ({ history, signal }) => {
    const result = guardCommerceTurn(await runTurn({ history, signal }));
    return result.status === "answered"
      ? { kind: "answer", text: result.text }
      : { kind: "handoff", text: result.text };
  };
}
