import { createHash, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";

import { createClient } from "@supabase/supabase-js";
import type { APIRequestContext } from "@playwright/test";

import type { Database, Json } from "../../../db/database.types";
import {
  deliverConnectorJob,
  listCalendarSlots,
} from "../../../lib/connectors/runtime/client";
import type { ConnectorFetch } from "../../../lib/connectors/runtime/http";
import {
  ConnectorFailure,
  type ConnectorJob,
  type ConnectorRuntime,
} from "../../../lib/connectors/runtime/types";
import {
  expect,
  expectAccessible,
  localDatabase,
  ownerA,
  seedPassword,
  tenantAId,
  test,
} from "../support";

import { leadContext, leadOpening } from "./lead-example";

test.use({ storageState: "tmp/e2e/owner-a.json" });

const siteId = "a0000000-0000-4000-8000-000000000101";
const connectorHost = "http://127.0.0.1:3210/api/test-connectors";
const secrets = {
  crm: "crm-pilot-secret-2026-connector",
  calendar: "calendar-pilot-secret-2026-connector",
  webhook: "webhook-pilot-secret-2026-connector",
};

const playwrightFetch =
  (request: APIRequestContext): ConnectorFetch =>
  async (url, init) => {
    const options: NonNullable<Parameters<APIRequestContext["fetch"]>[1]> = {
      headers: Object.fromEntries(new Headers(init.headers)),
      timeout: 8_000,
      failOnStatusCode: false,
    };
    if (init.method) options.method = init.method;
    if (typeof init.body === "string") options.data = init.body;
    const response = await request.fetch(url.toString(), options);
    if (!response.ok())
      throw new ConnectorFailure(
        response.status() >= 500 ? "UNAVAILABLE" : "REMOTE_REJECTED",
        response.status() >= 500,
        response.status(),
      );
    return { status: response.status(), data: await response.json() };
  };

async function drainConnectorJobs(request: APIRequestContext) {
  process.env.CAEL_TEST_HARNESS = "enabled";
  process.env.APP_BASE_URL = "http://127.0.0.1:3210";
  const database = localDatabase();
  const claimed = await database.rpc("claim_connector_jobs", { p_limit: 20 });
  expect(claimed.error).toBeNull();
  const result = {
    claimed: claimed.data?.length ?? 0,
    completed: 0,
    retrying: 0,
    deadLetter: 0,
    errors: [] as string[],
  };
  for (const row of claimed.data ?? []) {
    const runtimeResult = await database.rpc("get_connector_runtime", {
      p_connector_config_id: row.connector_config_id,
    });
    expect(runtimeResult.error).toBeNull();
    const config = runtimeResult.data?.[0];
    expect(config).toBeTruthy();
    const runtime: ConnectorRuntime = {
      id: config?.id ?? "",
      organizationId: config?.organization_id ?? "",
      kind: (config?.kind ?? "webhook") as ConnectorRuntime["kind"],
      endpointUrl: config?.endpoint_url ?? "",
      mapping: config?.mapping ?? {},
      tokenExpiresAt: config?.token_expires_at ?? null,
      secret: config?.secret ?? "",
    };
    const job: ConnectorJob = {
      id: row.id,
      organizationId: row.organization_id,
      connectorConfigId: row.connector_config_id,
      qualificationId: row.qualification_id,
      operation: row.operation as ConnectorJob["operation"],
      idempotencyKey: row.idempotency_key,
      payload: row.payload,
      payloadHash: row.payload_hash,
      attemptCount: row.attempt_count,
      maxAttempts: row.max_attempts,
    };
    const started = Date.now();
    try {
      const delivered = await deliverConnectorJob(
        runtime,
        job,
        playwrightFetch(request),
      );
      const completed = await database.rpc("complete_connector_job", {
        p_job_id: job.id,
        p_external_id: delivered.externalId,
        p_response_status: delivered.responseStatus,
        p_duration_ms: Date.now() - started,
      });
      expect(completed.error).toBeNull();
      result.completed += 1;
    } catch (error) {
      result.errors.push(
        error instanceof Error
          ? `${error.name}:${error.message}`
          : String(error),
      );
      const failure =
        error instanceof ConnectorFailure
          ? error
          : new ConnectorFailure("UNAVAILABLE", true);
      const args: Database["public"]["Functions"]["fail_connector_job"]["Args"] =
        {
          p_job_id: job.id,
          p_error_code: failure.code,
          p_retryable: failure.retryable,
          p_duration_ms: Date.now() - started,
        };
      if (failure.responseStatus !== null)
        args.p_response_status = failure.responseStatus;
      const failed = await database.rpc("fail_connector_job", args);
      expect(failed.error).toBeNull();
      if (failed.data === "retry_wait") result.retrying += 1;
      else result.deadLetter += 1;
    }
  }
  return result;
}

async function ownerClient() {
  const client = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const signedIn = await client.auth.signInWithPassword({
    email: ownerA,
    password: seedPassword,
  });
  expect(signedIn.error).toBeNull();
  return client;
}

const configuredIds = new Set<string>();
async function configure(
  client: Awaited<ReturnType<typeof ownerClient>>,
  input: {
    kind: "generic_crm" | "calendar" | "webhook";
    name: string;
    endpoint: string;
    mapping: Json;
    secret: string;
    expiresAt?: string;
  },
) {
  const existing = await client
    .from("connector_configs")
    .select("id")
    .eq("organization_id", tenantAId)
    .eq("kind", input.kind)
    .eq("name", input.name)
    .maybeSingle();
  expect(existing.error).toBeNull();
  const args: Database["public"]["Functions"]["configure_connector"]["Args"] = {
    p_organization_id: tenantAId,
    p_site_id: siteId,
    p_kind: input.kind,
    p_name: input.name,
    p_endpoint_url: input.endpoint,
    p_mapping: input.mapping,
    p_secret: input.secret,
    p_enabled: true,
  };
  if (input.expiresAt) args.p_token_expires_at = input.expiresAt;
  if (existing.data?.id) args.p_config_id = existing.data.id;
  const configured = await client.rpc("configure_connector", args);
  expect(configured.error).toBeNull();
  if (configured.data) configuredIds.add(configured.data);
  return configured.data ?? "";
}

async function seedLead(client: Awaited<ReturnType<typeof ownerClient>>) {
  let { data: keys } = await client
    .from("site_keys")
    .select("id")
    .eq("site_id", siteId)
    .eq("environment", "production")
    .is("revoked_at", null)
    .limit(1);
  if (!keys?.[0]) {
    const created = await client.rpc("create_site_key", {
      p_site_id: siteId,
      p_environment: "production",
      p_expires_at: null as unknown as string,
    });
    expect(created.error).toBeNull();
    keys = created.data ? [{ id: created.data.id }] : [];
  }
  const database = localDatabase();
  const session = await database.rpc("create_widget_session", {
    p_site_key_id: keys?.[0]?.id ?? "",
    p_hostname: "tenant-a.example.test",
    p_origin: "https://tenant-a.example.test",
    p_bootstrap_id: randomUUID(),
    p_client_hash: createHash("sha256").update(randomUUID()).digest("hex"),
    p_ttl_seconds: 1800,
  });
  expect(session.error).toBeNull();
  const sessionId = session.data?.[0]?.session_id ?? "";
  expect(
    (
      await database.rpc("widget_attach_visitor", {
        p_widget_session_id: sessionId,
        p_secret_hash: null as unknown as string,
        p_new_secret_hash: createHash("sha256")
          .update(randomUUID())
          .digest("base64url"),
      })
    ).error,
  ).toBeNull();
  const posted = await database.rpc("widget_post_message", {
    p_widget_session_id: sessionId,
    p_client_message_id: randomUUID(),
    p_body: leadOpening,
  });
  expect(posted.error).toBeNull();
  const conversationId = posted.data?.[0]?.conversation_id ?? "";
  expect(
    (
      await database.rpc("inbox_set_lead_context", {
        p_conversation_id: conversationId,
        p_context: {
          email: "pilot-lead@example.test",
          ...leadContext,
        },
      })
    ).error,
  ).toBeNull();
  return conversationId;
}

test.afterEach(async () => {
  if (!configuredIds.size) return;
  const result = await localDatabase()
    .from("connector_configs")
    .update({ enabled: false })
    .eq("organization_id", tenantAId)
    .eq("site_id", siteId)
    .in("id", [...configuredIds]);
  configuredIds.clear();
  expect(result.error).toBeNull();
});

test("qualified lead reaches CRM, signed webhook and calendar exactly once with panel retry", async ({
  page,
  request,
}) => {
  const reset = await request.post("/api/test-connectors/control/reset");
  expect(reset.ok()).toBe(true);
  const database = localDatabase();
  // The runner provisions a dedicated database. Never mutate unrelated jobs.
  expect(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).port).toBe("58781");
  const queue = await database
    .from("connector_jobs")
    .select("id", { count: "exact", head: true })
    .in("status", ["pending", "processing", "retry_wait"]);
  expect(queue.error).toBeNull();
  expect(queue.count).toBe(0);
  const client = await ownerClient();
  const goodCrmId = await configure(client, {
    kind: "generic_crm",
    name: "E2E CRM",
    endpoint: `${connectorHost}/crm/`,
    mapping: {
      fields: {
        email: "lead.email",
        need: "dossier.need",
        source: "source",
      },
      required: ["email", "need"],
    },
    secret: secrets.crm,
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  });
  const badCrmId = await configure(client, {
    kind: "generic_crm",
    name: "E2E CRM retry",
    endpoint: `${connectorHost}/crm/`,
    mapping: {
      fields: { phone: "lead.phone" },
      required: ["phone"],
    },
    secret: secrets.crm,
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  });
  const webhookId = await configure(client, {
    kind: "webhook",
    name: "E2E signed webhook",
    endpoint: `${connectorHost}/webhook`,
    mapping: { fields: {}, required: [] },
    secret: secrets.webhook,
  });
  const calendarId = await configure(client, {
    kind: "calendar",
    name: "E2E calendar",
    endpoint: `${connectorHost}/calendar/`,
    mapping: { fields: {}, required: [] },
    secret: secrets.calendar,
    expiresAt: new Date(Date.now() - 60_000).toISOString(),
  });
  expect([goodCrmId, badCrmId, webhookId, calendarId].every(Boolean)).toBe(
    true,
  );

  const conversationId = await seedLead(client);
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto(`/app/inbox?conversation=${conversationId}`);
  await page.getByRole("button", { name: "Önerilen · İnsan takibi" }).click();
  await expect(
    page.getByText("İnsan takibi yönlendirmesi kaydedildi."),
  ).toBeVisible();

  expect(await drainConnectorJobs(request)).toEqual({
    claimed: 3,
    completed: 2,
    retrying: 0,
    deadLetter: 1,
    errors: ["ConnectorFailure:MAPPING_FAILED"],
  });
  const overview = await page.context().newPage();
  await overview.goto("/app/overview");
  const delivery = overview.getByRole("region", { name: "Bağlantı durumu" });
  await expect(delivery).toContainText("1 başarısız");
  await expect(delivery).toContainText("Yetki süresi doldu");
  await page.reload();
  await expect(page.getByText("Hata: MAPPING_FAILED")).toBeVisible();
  await expect(
    page.getByText(/^crm-contact-[a-f0-9]{16}$/).first(),
  ).toBeVisible();
  await expect(page.getByText(/^delivery-[a-f0-9]{16}$/).first()).toBeVisible();
  await expect(page.getByText(secrets.crm)).toHaveCount(0);

  await configure(client, {
    kind: "generic_crm",
    name: "E2E CRM retry",
    endpoint: `${connectorHost}/crm/`,
    mapping: { fields: { email: "lead.email" }, required: ["email"] },
    secret: "",
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  });
  await page.getByRole("button", { name: "Teslimatı yeniden dene" }).click();
  await expect(
    page.getByText("Bağlayıcı teslimatı yeniden kuyruğa alındı."),
  ).toBeVisible();
  expect(await drainConnectorJobs(request)).toEqual({
    claimed: 1,
    completed: 1,
    retrying: 0,
    deadLetter: 0,
    errors: [],
  });

  await page.reload();
  await page.getByRole("button", { name: "Randevu sun" }).click();
  await expect(
    page.getByText("Takvim kullanılamıyor: EXPIRED_TOKEN"),
  ).toBeVisible();
  await configure(client, {
    kind: "calendar",
    name: "E2E calendar",
    endpoint: `${connectorHost}/calendar/`,
    mapping: { fields: {}, required: [] },
    secret: "",
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  });
  const qualification = await database
    .from("lead_qualifications")
    .select("id")
    .eq("conversation_id", conversationId)
    .single();
  expect(qualification.error).toBeNull();
  const calendarRuntime = await database.rpc("get_connector_runtime", {
    p_connector_config_id: calendarId,
  });
  expect(calendarRuntime.error).toBeNull();
  const calendar = calendarRuntime.data?.[0];
  const slots = await listCalendarSlots(
    {
      id: calendar?.id ?? "",
      organizationId: calendar?.organization_id ?? "",
      kind: "calendar",
      endpointUrl: calendar?.endpoint_url ?? "",
      mapping: calendar?.mapping ?? {},
      tokenExpiresAt: calendar?.token_expires_at ?? null,
      secret: calendar?.secret ?? "",
    },
    qualification.data?.id ?? "",
    playwrightFetch(request),
  );
  expect(slots).toHaveLength(1);
  const booking = await client.rpc("enqueue_calendar_booking", {
    p_qualification_id: qualification.data?.id ?? "",
    p_connector_config_id: calendarId,
    p_slot_id: slots[0]?.id ?? "",
    p_starts_at: slots[0]?.startsAt ?? "",
    p_idempotency_key: `${qualification.data?.id}:${calendarId}:${slots[0]?.id}`,
  });
  expect(booking.error).toBeNull();
  expect((await drainConnectorJobs(request)).claimed).toBe(4);
  await page.reload();
  await expect(page.getByText(/Randevu rezerve edildi/)).toBeVisible();
  await expect(page.getByText(/^booking-[a-f0-9]{16}$/).first()).toBeVisible();

  expect((await drainConnectorJobs(request)).claimed).toBe(0);
  await overview.reload();
  await expect(delivery.getByText("Etkin · Kuyruk boş")).toHaveCount(3);
  await overview.close();
  const state = await (
    await request.get("/api/test-connectors/control/state")
  ).json();
  expect(state.contacts).toBe(1);
  expect(state.bookings).toBe(1);
  const { count: appointmentCount } = await database
    .from("external_appointments")
    .select("id", { count: "exact", head: true })
    .eq("qualification_id", qualification.data?.id ?? "");
  expect(appointmentCount).toBe(1);

  await expectAccessible(page);
  const overflow = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("body *")]
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.right > document.documentElement.clientWidth + 1;
      })
      .slice(0, 10)
      .map((element) => ({
        tag: element.tagName,
        className: element.className,
        text: element.textContent?.trim().slice(0, 80),
        right: Math.round(element.getBoundingClientRect().right),
      })),
  );
  expect(overflow).toEqual([]);
  await mkdir("docs/evidence/P2.7/screenshots", { recursive: true });
  await page.screenshot({
    path: "docs/evidence/P2.7/screenshots/connectors-375.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.reload();
  await expectAccessible(page);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "docs/evidence/P2.7/screenshots/connectors-1440.png",
    fullPage: true,
  });
});
