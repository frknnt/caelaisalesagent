import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

import { toCountMap } from "./types";

/** One run per UTC day; a repeated call replays the stored result. */
export function dailyRetentionRunKey(now = new Date()) {
  return `daily:${now.toISOString().slice(0, 10)}`;
}

export async function runDailyRetention(now = new Date()) {
  const client = createAdminClient();
  const { data, error } = await client.rpc("run_retention", {
    p_run_key: dailyRetentionRunKey(now),
  });
  if (error) throw new Error("RETENTION_RUN_FAILED");
  const organizations = data ?? [];
  return {
    runKey: dailyRetentionRunKey(now),
    organizations: organizations.length,
    replayed: organizations.filter((item) => toCountMap(item.counts).replayed)
      .length,
  };
}
