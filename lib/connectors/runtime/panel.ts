import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import { listCalendarSlots } from "./client";
import { SupabaseConnectorRepository } from "./repository";
import type { CalendarSlot, ConnectorFailure } from "./types";

export type IntegrationJobView = {
  id: string;
  connectorName: string;
  connectorKind: string;
  operation: string;
  status: string;
  attemptCount: number;
  maxAttempts: number;
  lastErrorCode: string | null;
  externalId: string | null;
};

export type IntegrationPanelData = {
  jobs: IntegrationJobView[];
  externalIds: { kind: string; externalId: string }[];
  appointment: {
    externalId: string;
    startsAt: string;
    status: string;
  } | null;
  calendar: {
    configId: string;
    name: string;
    slots: CalendarSlot[];
    errorCode: string | null;
  } | null;
};

export async function loadIntegrationPanel(
  qualificationId: string,
  selectedRoute: string | null,
): Promise<IntegrationPanelData> {
  const client = await createClient();
  const [{ data: jobs }, { data: links }, { data: appointments }] =
    await Promise.all([
      client
        .from("connector_jobs")
        .select(
          "id,operation,status,attempt_count,max_attempts,last_error_code,external_id,connector_configs!inner(name,kind)",
        )
        .eq("qualification_id", qualificationId)
        .order("created_at", { ascending: false }),
      client
        .from("external_lead_links")
        .select("target_kind,external_id")
        .eq("qualification_id", qualificationId),
      client
        .from("external_appointments")
        .select("external_id,starts_at,status")
        .eq("qualification_id", qualificationId)
        .order("created_at", { ascending: false })
        .limit(1),
    ]);
  const panel: IntegrationPanelData = {
    jobs: (jobs ?? []).map((job) => {
      const config = job.connector_configs as unknown as {
        name: string;
        kind: string;
      };
      return {
        id: job.id,
        connectorName: config.name,
        connectorKind: config.kind,
        operation: job.operation,
        status: job.status,
        attemptCount: job.attempt_count,
        maxAttempts: job.max_attempts,
        lastErrorCode: job.last_error_code,
        externalId: job.external_id,
      };
    }),
    externalIds: (links ?? []).map((link) => ({
      kind: link.target_kind,
      externalId: link.external_id,
    })),
    appointment: appointments?.[0]
      ? {
          externalId: appointments[0].external_id,
          startsAt: appointments[0].starts_at,
          status: appointments[0].status,
        }
      : null,
    calendar: null,
  };
  if (selectedRoute !== "booking" || panel.appointment) return panel;

  const admin = createAdminClient();
  const { data: qualification } = await admin
    .from("lead_qualifications")
    .select("organization_id,site_id")
    .eq("id", qualificationId)
    .maybeSingle();
  if (!qualification) return panel;
  const { data: configs } = await client
    .from("connector_configs")
    .select("id,name")
    .eq("organization_id", qualification.organization_id)
    .eq("kind", "calendar")
    .eq("enabled", true)
    .or(`site_id.is.null,site_id.eq.${qualification.site_id}`)
    .order("created_at")
    .limit(1);
  const config = configs?.[0];
  if (!config) return panel;
  try {
    const runtime = await new SupabaseConnectorRepository().runtime(config.id);
    panel.calendar = {
      configId: config.id,
      name: config.name,
      slots: runtime ? await listCalendarSlots(runtime, qualificationId) : [],
      errorCode: runtime ? null : "CALENDAR_NOT_CONFIGURED",
    };
  } catch (error) {
    panel.calendar = {
      configId: config.id,
      name: config.name,
      slots: [],
      errorCode:
        (error as ConnectorFailure | undefined)?.code ?? "CALENDAR_UNAVAILABLE",
    };
  }
  return panel;
}
