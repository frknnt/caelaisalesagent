import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import { completeErasure } from "./erasure";
import {
  DEFAULT_RETENTION,
  RETENTION_FIELDS,
  toCountMap,
  type PrivacyOverview,
  type PrivacyRequest,
  type RetentionPolicy,
} from "./types";

/**
 * Reads run under the signed-in user's session: row level security returns
 * privacy rows to owners and admins of the organization only.
 */
export async function loadPrivacyOverview(
  organizationId: string,
): Promise<PrivacyOverview> {
  const client = await createClient();
  const [requests, links, policy, runs, grants, consents] = await Promise.all([
    client
      .from("data_subject_requests")
      .select(
        "id,kind,status,received_at,due_at,verified_at,verification_method,completed_at,rejection_reason,subject_visitor_ids,subject_conversion_session_ids,result",
      )
      .eq("organization_id", organizationId)
      .order("received_at", { ascending: false })
      .limit(50),
    client
      .from("data_subject_export_links")
      .select(
        "id,request_id,expires_at,download_count,max_downloads,revoked_at",
      )
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(50),
    client
      .from("retention_policies")
      .select(RETENTION_FIELDS.map((field) => field.key).join(","))
      .eq("organization_id", organizationId)
      .maybeSingle(),
    client
      .from("retention_runs")
      .select("id,run_key,cutoff_at,completed_at,counts")
      .eq("organization_id", organizationId)
      .order("completed_at", { ascending: false })
      .limit(10),
    client
      .from("support_access_grants")
      .select("id,support_user_id,reason,starts_at,expires_at,revoked_at")
      .eq("organization_id", organizationId)
      .order("starts_at", { ascending: false })
      .limit(20),
    client.rpc("consent_ledger", { p_organization_id: organizationId }),
  ]);
  if (
    requests.error ||
    links.error ||
    policy.error ||
    runs.error ||
    grants.error ||
    consents.error
  )
    throw new Error("PRIVACY_OVERVIEW_UNAVAILABLE");

  const storedPolicy = policy.data as Partial<RetentionPolicy> | null;
  return {
    requests: (requests.data ?? []).map((row): PrivacyRequest => ({
      id: row.id,
      kind: row.kind as PrivacyRequest["kind"],
      status: row.status as PrivacyRequest["status"],
      receivedAt: row.received_at,
      dueAt: row.due_at,
      verifiedAt: row.verified_at,
      verificationMethod: row.verification_method,
      completedAt: row.completed_at,
      rejectionReason: row.rejection_reason,
      subjectCount:
        row.subject_visitor_ids.length +
        row.subject_conversion_session_ids.length,
      result: toCountMap(row.result),
    })),
    exportLinks: (links.data ?? []).map((row) => ({
      id: row.id,
      requestId: row.request_id,
      expiresAt: row.expires_at,
      downloadCount: row.download_count,
      maxDownloads: row.max_downloads,
      revokedAt: row.revoked_at,
    })),
    retention: { ...DEFAULT_RETENTION, ...(storedPolicy ?? {}) },
    retentionCustomized: Boolean(storedPolicy),
    runs: (runs.data ?? []).map((row) => ({
      id: row.id,
      runKey: row.run_key,
      cutoffAt: row.cutoff_at,
      completedAt: row.completed_at,
      counts: toCountMap(row.counts),
    })),
    supportGrants: (grants.data ?? []).map((row) => ({
      id: row.id,
      supportUserId: row.support_user_id,
      reason: row.reason,
      startsAt: row.starts_at,
      expiresAt: row.expires_at,
      revokedAt: row.revoked_at,
    })),
    consents: (consents.data ?? []).slice(0, 100).map((row) => ({
      subjectType: row.subject_type,
      purpose: row.purpose,
      textVersion: row.text_version,
      granted: row.granted,
      source: row.source,
      recordedAt: row.recorded_at,
    })),
  };
}

/** The officer check runs inside each RPC under the user's own session. */
export async function eraseDataSubject(requestId: string) {
  const client = await createClient();
  return completeErasure(requestId, {
    listObjects: async (id) => {
      const { data, error } = await client.rpc("data_subject_storage_objects", {
        p_request_id: id,
      });
      if (error) throw error;
      return data ?? [];
    },
    removeObjects: async (bucket, paths) => {
      // Storage deletes need the service key; the object list above was
      // already authorized for this officer and request.
      const { error } = await createAdminClient()
        .storage.from(bucket)
        .remove(paths);
      if (error) throw new Error("storage_objects_remaining");
    },
    complete: async (id) => {
      const { data, error } = await client.rpc(
        "complete_data_subject_erasure",
        { p_request_id: id },
      );
      if (error) throw error;
      return data;
    },
  });
}
