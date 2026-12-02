import { cleanContext } from "@/widget/context";

import {
  baseHeaders,
  parseRecord,
  problem,
  readSmallBody,
  requireWidgetSession,
  type WidgetDeps,
} from "./handlers";
import { resolveMapping, storedContext, type TriggerRow } from "./triggers";

export interface ContextStore {
  /** Enabled triggers of the site, highest priority first. */
  triggers(siteId: string): Promise<TriggerRow[]>;
  /** The schema, only when it is published and belongs to this site. */
  publishedSchema(
    siteId: string,
    schemaId: string,
  ): Promise<{ id: string; name: string } | null>;
  record(
    sessionId: string,
    context: ReturnType<typeof storedContext>,
    triggerId: string | null,
  ): Promise<void>;
}

export interface ContextDeps extends WidgetDeps {
  contexts: ContextStore;
}

const MAX_CONTEXT_BYTES = 4096;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * POST /api/widget/v1/context: the page the visitor is on, from the frame.
 * Everything in the body came from the customer's page and is cleaned again
 * here; the answer is the form the site mapped to this context, if any.
 */
export async function handleContext(
  request: Request,
  deps: ContextDeps,
): Promise<Response> {
  const guard = await requireWidgetSession(request, deps);
  if (!guard.ok) return guard.response;
  const { session } = guard;
  const type = request.headers.get("content-type") ?? "";
  if (!/^application\/json(?:;|$)/i.test(type)) {
    return problem(415, "WIDGET_BAD_REQUEST");
  }
  const body = await readSmallBody(request, MAX_CONTEXT_BYTES);
  if (body === null) return problem(413, "WIDGET_BAD_REQUEST");
  const data = parseRecord(body);
  if (!data) return problem(400, "WIDGET_BAD_REQUEST");
  const requested =
    typeof data.triggerId === "string" && uuid.test(data.triggerId)
      ? data.triggerId
      : null;
  const context = cleanContext(data.context);

  try {
    const rows = await deps.contexts.triggers(session.siteId);
    const mapping = resolveMapping(rows, context, requested);
    await deps.contexts.record(
      session.sessionId,
      storedContext(context),
      mapping.triggerId,
    );
    const schema = mapping.conversionSchemaId
      ? await deps.contexts.publishedSchema(
          session.siteId,
          mapping.conversionSchemaId,
        )
      : null;
    deps.logger.info("widget.context_recorded", {
      siteId: session.siteId,
      triggered: mapping.triggerId !== null,
      mapped: schema !== null,
    });
    return Response.json(
      {
        conversion: schema ? { schemaId: schema.id, name: schema.name } : null,
        // P2.5 contract: the result template the site mapped to this context.
        resultTemplate: mapping.resultTemplateKey,
        opened: mapping.triggerId !== null,
      },
      { headers: baseHeaders },
    );
  } catch {
    deps.logger.warn("widget.context_failed", { siteId: session.siteId });
    // The conversation goes on without a mapping.
    return problem(503, "WIDGET_UNAVAILABLE");
  }
}
