import { mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";

import { expect, expectAccessible, localDatabase, test } from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

for (const width of [375, 1440])
  test(`billing shows manual invoice usage at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 1000 });
    await page.goto("/app/billing");
    await expect(
      page.getByRole("heading", { name: "Billing controls" }),
    ).toBeVisible();
    await expect(page.locator("dd").getByText("Manual invoice")).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Usage by entitlement" })
        .getByText("Agents"),
    ).toBeVisible();
    await expect(page.getByText("No open usage alerts.")).toBeVisible();
    await page.getByRole("link", { name: "Back to workspace" }).focus();
    await expect(
      page.getByRole("link", { name: "Back to workspace" }),
    ).toBeFocused();
    await expectAccessible(page);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      ),
    ).toBe(false);
    await mkdir("docs/evidence/P3.3/screenshots", { recursive: true });
    await page.screenshot({
      path: `docs/evidence/P3.3/screenshots/billing-${width}.png`,
      fullPage: true,
    });
  });

test("quota reservation is atomic under a race", async () => {
  const db = localDatabase();
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const organizationId = randomUUID();
  const planId = `race_${suffix}`;
  const { error: planError } = await db
    .from("billing_plans")
    .insert({ id: planId, name: "Race proof", billing_mode: "manual_invoice" });
  expect(planError).toBeNull();
  const metrics = [
    "agent",
    "site",
    "message",
    "ingestion",
    "storage",
    "seat",
    "connector",
    "llm_cost_micros",
  ];
  const { error: entitlementError } = await db.from("plan_entitlements").insert(
    metrics.map((metric) => ({
      plan_id: planId,
      metric,
      soft_limit: metric === "site" ? 1 : null,
      hard_limit: metric === "site" ? 1 : null,
      grace_amount: 0,
    })),
  );
  expect(entitlementError).toBeNull();
  const { error: organizationError } = await db.from("organizations").insert({
    id: organizationId,
    name: "Race Proof Internal",
    public_name: "Race Proof",
    slug: `race-${suffix}`,
  });
  expect(organizationError).toBeNull();
  const { error: subscriptionError } = await db
    .from("billing_subscriptions")
    .update({ plan_id: planId })
    .eq("organization_id", organizationId);
  expect(subscriptionError).toBeNull();

  const insertSite = (name: string) =>
    db.from("sites").insert({
      organization_id: organizationId,
      name,
      public_name: name,
      widget_title: "Race Assistant",
    });
  const results = await Promise.all([
    insertSite("Race Site One"),
    insertSite("Race Site Two"),
  ]);
  expect(results.filter((result) => result.error === null)).toHaveLength(1);
  expect(
    results.filter((result) =>
      result.error?.message.includes("quota_exceeded"),
    ),
  ).toHaveLength(1);
  const { data: usage, error: usageError } = await db
    .from("usage_ledger")
    .select("quantity")
    .eq("organization_id", organizationId)
    .eq("metric", "site");
  expect(usageError).toBeNull();
  expect(usage?.reduce((sum, row) => sum + Number(row.quantity), 0)).toBe(1);
});
