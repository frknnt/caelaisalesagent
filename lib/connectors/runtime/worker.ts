import "server-only";

import { deliverConnectorJob } from "./client";
import { SupabaseConnectorRepository } from "./repository";
import { ConnectorFailure } from "./types";

export type ConnectorBatchResult = {
  claimed: number;
  completed: number;
  retrying: number;
  deadLetter: number;
};

export class ConnectorWorker {
  constructor(
    private readonly repository = new SupabaseConnectorRepository(),
  ) {}

  async processBatch(limit = 20): Promise<ConnectorBatchResult> {
    const jobs = await this.repository.claim(limit);
    const result: ConnectorBatchResult = {
      claimed: jobs.length,
      completed: 0,
      retrying: 0,
      deadLetter: 0,
    };
    for (const job of jobs) {
      const started = Date.now();
      try {
        const runtime = await this.repository.runtime(job.connectorConfigId);
        if (!runtime) throw new ConnectorFailure("AUTH_REJECTED", false, null);
        const delivered = await deliverConnectorJob(runtime, job);
        await this.repository.complete(job.id, delivered, Date.now() - started);
        result.completed += 1;
      } catch (error) {
        const failure =
          error instanceof ConnectorFailure
            ? error
            : new ConnectorFailure("UNAVAILABLE", true, null);
        const status = await this.repository.fail(
          job.id,
          failure,
          Date.now() - started,
        );
        if (status === "retry_wait") result.retrying += 1;
        else result.deadLetter += 1;
      }
    }
    return result;
  }
}
