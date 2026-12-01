import type { ConversationDeps } from "@/lib/widget/conversation";
import {
  baseHeaders,
  problem,
  requireWidgetSession,
} from "@/lib/widget/handlers";

import type { PublicFieldState } from "./repository";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface PrefillDeps extends ConversationDeps {
  prefill(input: {
    sessionId: string;
    conversationId: string;
  }): Promise<PublicFieldState | null>;
}

/**
 * POST /api/conversions/v1/prefill. Called by the widget frame, which holds
 * the widget session token; the token never reaches the form iframe. The
 * conversation is the one bound to that widget session, so a visitor can only
 * prefill from their own messages, and SQL rejects any other site.
 */
export async function handlePrefill(
  request: Request,
  deps: PrefillDeps,
): Promise<Response> {
  const guard = await requireWidgetSession(request, deps);
  if (!guard.ok) return guard.response;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return problem(400, "WIDGET_BAD_REQUEST");
  }
  const sessionId = (body as { sessionId?: unknown } | null)?.sessionId;
  if (typeof sessionId !== "string" || !uuidPattern.test(sessionId))
    return problem(400, "WIDGET_BAD_REQUEST");
  let conversationId: string | null;
  try {
    conversationId = (
      await deps.conversations.conversation({
        widgetSessionId: guard.session.sessionId,
        limit: 1,
      })
    ).conversationId;
  } catch {
    return problem(409, "WIDGET_VISITOR_REQUIRED");
  }
  if (!conversationId) return problem(409, "WIDGET_VISITOR_REQUIRED");
  const state = await deps.prefill({ sessionId, conversationId });
  if (!state) return problem(403, "WIDGET_DENIED");
  deps.logger.info("conversion.prefilled", {
    siteId: guard.session.siteId,
    fields: Object.keys(state.fields).length,
  });
  return Response.json(state, { headers: baseHeaders });
}
