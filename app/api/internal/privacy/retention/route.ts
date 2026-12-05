import { timingSafeEqual } from "node:crypto";

import { withApiObservability } from "@/lib/observability/api-route";
import { runDailyRetention } from "@/lib/privacy/retention";

export const dynamic = "force-dynamic";

const validWorkerToken = (authorization: string | null) => {
  const expected = Buffer.from(process.env.RETENTION_WORKER_TOKEN ?? "");
  const provided = Buffer.from(authorization?.replace(/^Bearer\s+/i, "") ?? "");
  return (
    expected.length >= 32 &&
    expected.length === provided.length &&
    timingSafeEqual(expected, provided)
  );
};

// A scheduler calls this once a day; the run key makes retries replay the
// stored result instead of deleting twice.
export const POST = withApiObservability(
  "/api/internal/privacy/retention",
  async ({ request }) => {
    if (!validWorkerToken(request.headers.get("authorization")))
      return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    return Response.json(await runDailyRetention());
  },
);
