import { serveExperimentVariants } from "@/lib/experiments/repository";
import { handleExperimentAssignments } from "@/lib/experiments/widget";
import {
  withApiObservability,
  type ApiRequest,
} from "@/lib/observability/api-route";
import { readWidgetConfig } from "@/lib/widget/config";
import { supabaseWidgetStore } from "@/lib/widget/supabase-store";

export const dynamic = "force-dynamic";
export const POST = withApiObservability(
  "/api/widget/v1/experiments",
  ({ request, logger }: ApiRequest) =>
    handleExperimentAssignments(request, {
      config: readWidgetConfig(process.env, process.env.NODE_ENV),
      store: supabaseWidgetStore,
      serve: serveExperimentVariants,
      logger,
      now: () => new Date(),
    }),
);
