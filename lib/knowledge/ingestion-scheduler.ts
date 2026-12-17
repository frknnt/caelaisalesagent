import "server-only";

import { createLogger } from "@/lib/observability/logger";

export function shouldSchedule(
  env: Readonly<Record<string, string | undefined>>,
) {
  if (env.VERCEL || (env.INGESTION_WORKER_TOKEN?.trim().length ?? 0) < 32)
    return false;
  if (env.INGESTION_SCHEDULER) return env.INGESTION_SCHEDULER === "on";
  if (env.NODE_ENV !== "development") return false;
  const url = URL.parse(env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  return !!url && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}

/** Schedule the next poll only after this batch settles, including failures. */
export function scheduleIngestion(
  run = async () => (await import("./ingestion-runner")).runIngestionBatch(),
) {
  const logger = createLogger();
  const poll = async () => {
    try {
      await run();
    } catch {
      logger.error("ingestion.poll_failed", null);
    } finally {
      setTimeout(poll, 5_000).unref();
    }
  };
  setTimeout(poll, 5_000).unref();
}
