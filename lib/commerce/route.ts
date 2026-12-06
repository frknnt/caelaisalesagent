import "server-only";

import {
  withApiObservability,
  type ApiRequest,
} from "@/lib/observability/api-route";
import { createAdminClient } from "@/lib/supabase/admin";
import { readWidgetConfig } from "@/lib/widget/config";
import { supabaseWidgetStore } from "@/lib/widget/supabase-store";

import { handleCommerceWebhook, type CommerceDeps } from "./handlers";
import {
  commerceProviderForWidget,
  resolveCommerceProvider,
  resolveIdentityChannel,
} from "./registry";
import { supabaseCommerceRepository } from "./supabase-repository";

/** Binds a widget commerce handler to this process. */
export function commerceRoute(
  route: string,
  handler: (request: Request, deps: CommerceDeps) => Promise<Response>,
) {
  return withApiObservability(route, ({ request, logger }: ApiRequest) =>
    handler(request, {
      config: readWidgetConfig(process.env, process.env.NODE_ENV),
      store: supabaseWidgetStore,
      logger,
      now: () => new Date(),
      providerFor: (siteId) => commerceProviderForWidget(siteId),
      repository: supabaseCommerceRepository,
      identity: resolveIdentityChannel(),
    }),
  );
}

async function organizationOfSite(siteId: string) {
  const { data } = await createAdminClient()
    .from("sites")
    .select("organization_id")
    .eq("id", siteId)
    .maybeSingle();
  return data?.organization_id ?? null;
}

export const commerceWebhookRoute = withApiObservability(
  "/api/commerce/v1/webhooks/[provider]/[siteId]",
  async (
    { request, logger }: ApiRequest,
    context: { params: Promise<{ provider: string; siteId: string }> },
  ) => {
    const { provider, siteId } = await context.params;
    return handleCommerceWebhook(request, siteId, {
      // The provider must be the one the site sells with.
      provider:
        resolveCommerceProvider(provider) === commerceProviderForWidget(siteId)
          ? commerceProviderForWidget(siteId)
          : null,
      repository: supabaseCommerceRepository,
      organizationOfSite,
      logger,
      now: () => new Date(),
    });
  },
);
