import {
  withApiObservability,
  type ApiRequest,
} from "@/lib/observability/api-route";
import { handleContext } from "@/lib/widget/context-handler";
import { readWidgetConfig } from "@/lib/widget/config";
import { supabaseContextStore } from "@/lib/widget/supabase-context-store";
import { supabaseWidgetStore } from "@/lib/widget/supabase-store";

export const dynamic = "force-dynamic";

export const POST = withApiObservability(
  "/api/widget/v1/context",
  ({ request, logger }: ApiRequest) =>
    handleContext(request, {
      config: readWidgetConfig(process.env, process.env.NODE_ENV),
      store: supabaseWidgetStore,
      contexts: supabaseContextStore,
      logger,
      now: () => new Date(),
    }),
);
