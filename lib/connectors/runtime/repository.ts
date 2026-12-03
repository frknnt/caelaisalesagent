import "server-only";

import type { Database, Json } from "@/db/database.types";
import { createAdminClient } from "@/lib/supabase/admin";

import type { ConnectorJob, ConnectorRuntime } from "./types";

export class SupabaseConnectorRepository {
  private readonly admin = createAdminClient();

  async claim(limit = 20): Promise<ConnectorJob[]> {
    const { data, error } = await this.admin.rpc("claim_connector_jobs", {
      p_limit: limit,
    });
    if (error) throw error;
    return (data ?? []).map((job) => ({
      id: job.id,
      organizationId: job.organization_id,
      connectorConfigId: job.connector_config_id,
      qualificationId: job.qualification_id,
      operation: job.operation as ConnectorJob["operation"],
      idempotencyKey: job.idempotency_key,
      payload: job.payload,
      payloadHash: job.payload_hash,
      attemptCount: job.attempt_count,
      maxAttempts: job.max_attempts,
    }));
  }

  async runtime(configId: string): Promise<ConnectorRuntime | null> {
    const { data, error } = await this.admin.rpc("get_connector_runtime", {
      p_connector_config_id: configId,
    });
    if (error) throw error;
    const config = data?.[0];
    if (!config) return null;
    return {
      id: config.id,
      organizationId: config.organization_id,
      kind: config.kind as ConnectorRuntime["kind"],
      endpointUrl: config.endpoint_url,
      mapping: config.mapping as Json,
      tokenExpiresAt: config.token_expires_at,
      secret: config.secret,
    };
  }

  async complete(
    jobId: string,
    result: { externalId: string; responseStatus: number },
    durationMs: number,
  ) {
    const { error } = await this.admin.rpc("complete_connector_job", {
      p_job_id: jobId,
      p_external_id: result.externalId,
      p_response_status: result.responseStatus,
      p_duration_ms: durationMs,
    });
    if (error) throw error;
  }

  async fail(
    jobId: string,
    failure: {
      code: string;
      retryable: boolean;
      responseStatus: number | null;
    },
    durationMs: number,
  ) {
    const args: Database["public"]["Functions"]["fail_connector_job"]["Args"] =
      {
        p_job_id: jobId,
        p_error_code: failure.code,
        p_retryable: failure.retryable,
        p_duration_ms: durationMs,
      };
    if (failure.responseStatus !== null)
      args.p_response_status = failure.responseStatus;
    const { data, error } = await this.admin.rpc("fail_connector_job", args);
    if (error) throw error;
    return data;
  }
}
