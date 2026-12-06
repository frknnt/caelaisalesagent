import type { Logger } from "@/lib/observability/logger";
import { requireWidgetSession, type WidgetDeps } from "@/lib/widget/handlers";
import type { ServedVariant } from "./types";

export interface ExperimentServeDeps extends WidgetDeps {
  serve: (input: {
    organizationId: string;
    siteId: string;
    sessionId: string;
    fieldKeys: string[];
  }) => Promise<ServedVariant[]>;
  logger: Logger;
}

const FIELD_KEY = /^[a-z][a-z0-9_-]{0,63}$/;

/**
 * POST /api/widget/v1/experiments: question variants for the verified session.
 * The body names questions only; variant choice stays server-side. A failure
 * serves the published question (empty list) instead of breaking the form.
 */
export async function handleExperimentAssignments(
  request: Request,
  deps: ExperimentServeDeps,
) {
  const guard = await requireWidgetSession(request, deps);
  if (!guard.ok) return guard.response;
  if (
    !/^application\/json(?:;|$)/i.test(
      request.headers.get("content-type") ?? "",
    )
  )
    return Response.json({ code: "EXPERIMENT_BAD_REQUEST" }, { status: 415 });
  const text = await request.text();
  if (text.length > 4096)
    return Response.json({ code: "EXPERIMENT_BAD_REQUEST" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ code: "EXPERIMENT_BAD_REQUEST" }, { status: 400 });
  }
  const fieldKeys =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as { fieldKeys?: unknown }).fieldKeys
      : undefined;
  if (
    !Array.isArray(fieldKeys) ||
    fieldKeys.length < 1 ||
    fieldKeys.length > 20 ||
    fieldKeys.some((key) => typeof key !== "string" || !FIELD_KEY.test(key)) ||
    Object.keys(body as object).some((key) => key !== "fieldKeys")
  )
    return Response.json({ code: "EXPERIMENT_BAD_REQUEST" }, { status: 400 });
  const headers = { "cache-control": "no-store" };
  try {
    const variants = await deps.serve({
      organizationId: guard.session.organizationId,
      siteId: guard.session.siteId,
      sessionId: guard.session.sessionId,
      fieldKeys: [...new Set(fieldKeys as string[])],
    });
    return Response.json(
      {
        variants: variants.map((item) => ({
          fieldKey: item.targetFieldKey,
          variantKey: item.variantKey,
          config: item.config,
        })),
      },
      { headers },
    );
  } catch {
    deps.logger.warn("experiments.serve_failed", {
      siteId: guard.session.siteId,
      count: fieldKeys.length,
    });
    return Response.json({ variants: [], fallback: true }, { headers });
  }
}
