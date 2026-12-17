import "server-only";

import { SupabaseWorkerRepository } from "./supabase-repository";
import { IngestionWorker, WebhookMalwareScanner } from "./worker";

function createWorker() {
  return new IngestionWorker(
    new SupabaseWorkerRepository(),
    new WebhookMalwareScanner(
      process.env.INGESTION_MALWARE_SCANNER_URL,
      process.env.INGESTION_MALWARE_SCANNER_TOKEN,
    ),
  );
}

/** Bound new claims, never interrupt a job already being processed. */
export async function runIngestionBatch(
  limit: 1 | 12 = 12,
  worker: Pick<IngestionWorker, "processNext"> = createWorker(),
) {
  const deadline = performance.now() + 40_000;
  let processed = 0;
  while (processed < limit && performance.now() < deadline) {
    if (!(await worker.processNext())) break;
    processed++;
  }
  return processed;
}
