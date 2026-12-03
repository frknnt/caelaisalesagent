import { timingSafeEqual } from "node:crypto";

import { ConnectorWorker } from "@/lib/connectors/runtime/worker";
import { withApiObservability } from "@/lib/observability/api-route";

export const dynamic = "force-dynamic";

const matches = (provided: string, expected: string) => {
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  return (
    right.length >= 32 &&
    left.length === right.length &&
    timingSafeEqual(left, right)
  );
};

export const POST = withApiObservability(
  "/api/internal/connectors",
  async ({ request }) => {
    const token = process.env.CONNECTOR_WORKER_TOKEN ?? "";
    const provided =
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    if (!token || !provided || !matches(provided, token))
      return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    return Response.json(await new ConnectorWorker().processBatch());
  },
);
