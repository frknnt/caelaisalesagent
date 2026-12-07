import { mkdir } from "node:fs/promises";

import { signedWebhookHeaders } from "../../../lib/connectors/runtime/signature";
import {
  crmWebhookConnectorId,
  crmWebhookTestSecret,
} from "../../../scripts/e2e-environment.mjs";
import { expect, expectAccessible, test } from "../support";
import { localDatabase, tenantAId } from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

for (const width of [375, 1440])
  test(`revenue follows CRM outcomes at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 1000 });
    await page.goto("/app/revenue");
    await expect(
      page.getByRole("heading", { name: "CRM outcome and revenue" }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Revenue summary" }).getByText("100%"),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Totals by currency" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Record a verified sales outcome" }),
    ).toBeVisible();
    await expectAccessible(page);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      ),
    ).toBe(false);
    await mkdir("docs/evidence/P5.1/screenshots", { recursive: true });
    await page.screenshot({
      path: `docs/evidence/P5.1/screenshots/revenue-${width}.png`,
      fullPage: true,
    });
  });

test("revenue filters are keyboard reachable and empty data is not zero", async ({
  page,
}) => {
  await page.goto("/app/revenue");
  // focus() does not wait for visibility; a streamed form that is not
  // revealed yet cannot take focus and Tab would start from the page top.
  await expect(page.getByLabel("Timezone")).toBeVisible();
  await page.getByLabel("Timezone").focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Update report" }),
  ).toBeFocused();
  await page.getByLabel("Month", { exact: true }).fill("2000-01");
  await page.getByRole("button", { name: "Update report" }).click();
  await expect(
    page.getByText("Revenue has not been synced yet."),
  ).toBeVisible();
  await expect(page.getByText("No data").first()).toBeVisible();
});

test("invalid revenue timezone fails without mutating CRM data", async ({
  page,
}) => {
  await page.goto("/app/revenue?timezone=Mars%2FOlympus");
  await expect(
    page.getByRole("heading", { name: "Revenue report unavailable" }),
  ).toBeVisible();
  await expect(
    page.getByText("No CRM outcomes or revenue records were changed.", {
      exact: false,
    }),
  ).toBeVisible();
});

test("signed CRM webhook is tenant-safe, replay-safe and idempotent", async ({
  request,
}) => {
  const database = localDatabase();
  const { error: configError } = await database
    .from("connector_configs")
    .upsert({
      id: crmWebhookConnectorId,
      organization_id: tenantAId,
      site_id: "a0000000-0000-4000-8000-000000000101",
      kind: "generic_crm",
      name: "P5.1 inbound outcome test",
      endpoint_url: "https://crm.example.test/outcomes",
      mapping: { fields: {}, required: [] },
      vault_secret_id: "f5100000-0000-4000-8000-000000000502",
      enabled: true,
    });
  expect(configError).toBeNull();
  const event = {
    eventId: "f5100000-0000-4000-8000-000000000503",
    organizationId: tenantAId,
    siteId: "a0000000-0000-4000-8000-000000000101",
    connectorConfigId: crmWebhookConnectorId,
    externalId: "webhook-deal-1",
    leadId: "f5100000-0000-4000-8000-000000000504",
    sessionId: "f5100000-0000-4000-8000-000000000505",
    variantKey: "baseline",
    eventKind: "snapshot",
    stageKey: "closed-won",
    stageName: "Closed won",
    outcome: "won",
    revenueMinor: 50000,
    currency: "USD",
    occurredAt: new Date().toISOString(),
  };
  const body = JSON.stringify(event);
  const headers = {
    "content-type": "application/json",
    ...signedWebhookHeaders(crmWebhookTestSecret, event.eventId, body),
  };
  const first = await request.fetch("/api/crm/v1/outcomes", {
    method: "POST",
    data: body,
    headers,
  });
  expect(first.status()).toBe(200);
  expect(await first.json()).toEqual({ status: "inserted" });
  const duplicate = await request.fetch("/api/crm/v1/outcomes", {
    method: "POST",
    data: body,
    headers,
  });
  expect(await duplicate.json()).toEqual({ status: "duplicate" });

  const changedBody = JSON.stringify({ ...event, revenueMinor: 60000 });
  const changedHeaders = {
    "content-type": "application/json",
    ...signedWebhookHeaders(crmWebhookTestSecret, event.eventId, changedBody),
  };
  const conflict = await request.fetch("/api/crm/v1/outcomes", {
    method: "POST",
    data: changedBody,
    headers: changedHeaders,
  });
  expect(conflict.status()).toBe(409);

  const crossTenantBody = JSON.stringify({
    ...event,
    eventId: "f5100000-0000-4000-8000-000000000506",
    organizationId: "b0000000-0000-4000-8000-000000000001",
  });
  const crossTenantHeaders = {
    "content-type": "application/json",
    ...signedWebhookHeaders(
      crmWebhookTestSecret,
      "f5100000-0000-4000-8000-000000000506",
      crossTenantBody,
    ),
  };
  const denied = await request.fetch("/api/crm/v1/outcomes", {
    method: "POST",
    data: crossTenantBody,
    headers: crossTenantHeaders,
  });
  expect(denied.status()).toBe(403);
});
