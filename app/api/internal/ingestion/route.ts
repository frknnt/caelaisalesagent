import { timingSafeEqual } from "node:crypto";

import { runIngestionBatch } from "@/lib/knowledge/ingestion-runner";
import { withApiObservability } from "@/lib/observability/api-route";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

function workerEndpoint(cron: boolean) {
  return withApiObservability(
    "/api/internal/ingestion",
    async ({ request }) => {
      const worker = process.env.INGESTION_WORKER_TOKEN?.trim() ?? "";
      const secret = cron ? (process.env.CRON_SECRET?.trim() ?? "") : worker;
      const expected = Buffer.from(secret);
      const provided = Buffer.from(
        request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ??
          "",
      );
      if (
        worker.length < 32 ||
        secret.length < 32 ||
        provided.length !== expected.length ||
        !timingSafeEqual(provided, expected)
      )
        return Response.json({ error: "NOT_FOUND" }, { status: 404 });

      const count = await runIngestionBatch(cron ? 12 : 1);
      return Response.json(
        cron ? { processed: count > 0, count } : { processed: count > 0 },
        { headers: { "cache-control": "no-store" } },
      );
    },
  );
}

export const POST = workerEndpoint(false);
export const GET = workerEndpoint(true);

// Next otherwise invokes GET for HEAD, which would consume queue messages.
export function HEAD() {
  return new Response(null, { status: 405 });
}
