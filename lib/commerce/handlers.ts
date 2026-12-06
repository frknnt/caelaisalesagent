import {
  baseHeaders,
  parseRecord,
  readSmallBody,
  requireWidgetSession,
  type WidgetDeps,
} from "@/lib/widget/handlers";
import type { Logger } from "@/lib/observability/logger";

import type { CommerceRepository } from "./repository";
import {
  confirmCheckout,
  handleProviderEvent,
  lookupOrderStatus,
  startIdentityVerification,
  verifyIdentity,
  type IdentityChannel,
} from "./service";
import type { CommerceProvider } from "./types";

export interface CommerceDeps extends WidgetDeps {
  /** Commerce is per site; null means the site does not sell. */
  providerFor: (siteId: string) => CommerceProvider | null;
  repository: CommerceRepository;
  identity: IdentityChannel | null;
}

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const hex64 = /^[0-9a-f]{64}$/;

function reply(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status, headers: baseHeaders });
}
const fail = (status: number, code: string) =>
  reply(status, { error: { code } });

async function guarded(request: Request, deps: CommerceDeps) {
  const guard = await requireWidgetSession(request, deps);
  if (!guard.ok) return { ok: false as const, response: guard.response };
  const text = await readSmallBody(request);
  const json = text === null ? null : parseRecord(text);
  if (!json)
    return { ok: false as const, response: fail(400, "COMMERCE_BAD_REQUEST") };
  return {
    ok: true as const,
    json,
    scope: {
      organizationId: guard.session.organizationId,
      siteId: guard.session.siteId,
      widgetSessionId: guard.session.sessionId,
    },
  };
}

/**
 * POST /api/widget/v1/commerce/checkout: the visitor pressed "confirm" on a
 * quote. `confirm: true` must be explicit; the model cannot call this route.
 */
export async function handleCheckoutConfirm(
  request: Request,
  deps: CommerceDeps,
): Promise<Response> {
  const input = await guarded(request, deps);
  if (!input.ok) return input.response;
  const provider = deps.providerFor(input.scope.siteId);
  if (!provider) return fail(404, "COMMERCE_NOT_ENABLED");
  const { checkoutId, quoteHash, confirm } = input.json;
  if (
    confirm !== true ||
    typeof checkoutId !== "string" ||
    !uuid.test(checkoutId) ||
    typeof quoteHash !== "string" ||
    !hex64.test(quoteHash)
  )
    return fail(400, "COMMERCE_BAD_REQUEST");
  const result = await confirmCheckout({
    provider,
    repository: deps.repository,
    scope: input.scope,
    checkoutId,
    quoteHash,
    returnUrl: null,
  });
  deps.logger.info("commerce.checkout_confirm", { outcome: result.status });
  switch (result.status) {
    case "redirect":
      return reply(200, { redirectUrl: result.redirectUrl });
    case "price_changed":
      return reply(409, {
        error: { code: "COMMERCE_PRICE_CHANGED" },
        quote: result.quote,
      });
    case "stock_changed":
      return reply(409, {
        error: { code: "COMMERCE_STOCK_CHANGED" },
        problems: result.problems,
      });
    case "not_found":
      return fail(404, "COMMERCE_CHECKOUT_NOT_FOUND");
    case "redirect_invalid":
      return fail(502, "COMMERCE_PROVIDER_REDIRECT_INVALID");
    default:
      return fail(409, `COMMERCE_${result.status.toUpperCase()}`);
  }
}

/** POST /api/widget/v1/commerce/identity: start or verify a one-time code. */
export async function handleIdentity(
  request: Request,
  deps: CommerceDeps,
): Promise<Response> {
  const input = await guarded(request, deps);
  if (!input.ok) return input.response;
  if (!deps.identity || !deps.providerFor(input.scope.siteId))
    return fail(404, "COMMERCE_NOT_ENABLED");
  const { action } = input.json;
  if (action === "start" && typeof input.json.contact === "string") {
    const result = await startIdentityVerification({
      repository: deps.repository,
      channel: deps.identity,
      scope: input.scope,
      contact: input.json.contact.slice(0, 254),
    });
    if (result.status !== "sent")
      return result.status === "rate_limited"
        ? fail(429, "COMMERCE_RATE_LIMITED")
        : fail(400, "COMMERCE_CONTACT_INVALID");
    // Same answer whether or not the contact has orders.
    return reply(202, { challengeId: result.challengeId });
  }
  if (
    action === "verify" &&
    typeof input.json.challengeId === "string" &&
    uuid.test(input.json.challengeId) &&
    typeof input.json.code === "string"
  ) {
    const verified = await verifyIdentity({
      repository: deps.repository,
      scope: input.scope,
      challengeId: input.json.challengeId,
      code: input.json.code,
    });
    return verified
      ? reply(200, { verified: true })
      : fail(403, "COMMERCE_IDENTITY_NOT_VERIFIED");
  }
  return fail(400, "COMMERCE_BAD_REQUEST");
}

/** POST /api/widget/v1/commerce/orders: status for a verified owner only. */
export async function handleOrderStatus(
  request: Request,
  deps: CommerceDeps,
): Promise<Response> {
  const input = await guarded(request, deps);
  if (!input.ok) return input.response;
  if (!deps.identity || !deps.providerFor(input.scope.siteId))
    return fail(404, "COMMERCE_NOT_ENABLED");
  const { challengeId, orderRef } = input.json;
  if (
    typeof challengeId !== "string" ||
    !uuid.test(challengeId) ||
    typeof orderRef !== "string"
  )
    return fail(400, "COMMERCE_BAD_REQUEST");
  const order = await lookupOrderStatus({
    repository: deps.repository,
    scope: input.scope,
    challengeId,
    orderRef,
  });
  // "Not yours" and "no such order" look the same.
  return order ? reply(200, { order }) : fail(404, "COMMERCE_ORDER_NOT_FOUND");
}

export interface WebhookDeps {
  provider: CommerceProvider | null;
  repository: CommerceRepository;
  organizationOfSite: (siteId: string) => Promise<string | null>;
  logger: Logger;
  now: () => Date;
}

const WEBHOOK_BODY_BYTES = 16_384;

/** POST /api/commerce/v1/webhooks/{provider}/{siteId}: signed provider events. */
export async function handleCommerceWebhook(
  request: Request,
  siteId: string,
  deps: WebhookDeps,
): Promise<Response> {
  if (!deps.provider) return fail(404, "COMMERCE_NOT_ENABLED");
  if (!uuid.test(siteId)) return fail(404, "COMMERCE_NOT_ENABLED");
  const rawBody = await readSmallBody(request, WEBHOOK_BODY_BYTES);
  if (rawBody === null) return fail(413, "COMMERCE_BAD_REQUEST");
  const organizationId = await deps.organizationOfSite(siteId);
  if (!organizationId) return fail(404, "COMMERCE_NOT_ENABLED");
  const result = await handleProviderEvent({
    provider: deps.provider,
    repository: deps.repository,
    organizationId,
    rawBody,
    headers: request.headers,
    now: deps.now(),
  });
  deps.logger.info("commerce.provider_event", {
    provider: deps.provider.name,
    status: result.status,
    ...(result.status === "payment" ? { applied: result.applied } : {}),
  });
  if (result.status === "rejected") return fail(401, "COMMERCE_EVENT_REJECTED");
  if (result.status === "payment" && result.applied === "unknown_checkout")
    return fail(404, "COMMERCE_CHECKOUT_NOT_FOUND");
  return reply(200, {
    received: true,
    ...(result.status === "payment" ? { applied: result.applied } : {}),
  });
}
