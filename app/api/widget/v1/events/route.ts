import { handleAnalyticsEvents } from "@/lib/analytics/ingestion";
import { supabaseAnalyticsWriter } from "@/lib/analytics/repository";
import {
  withApiObservability,
  type ApiRequest,
} from "@/lib/observability/api-route";
import { readWidgetConfig } from "@/lib/widget/config";
import { supabaseWidgetStore } from "@/lib/widget/supabase-store";

export const dynamic = "force-dynamic";
export const POST = withApiObservability(
  "/api/widget/v1/events",
  ({ request, logger }: ApiRequest) =>
    handleAnalyticsEvents(request, {
      config: readWidgetConfig(process.env, process.env.NODE_ENV),
      store: supabaseWidgetStore,
      writer: supabaseAnalyticsWriter,
      logger,
      now: () => new Date(),
    }),
);
