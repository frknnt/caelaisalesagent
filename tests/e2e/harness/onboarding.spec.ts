import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";

import type { Page } from "@playwright/test";

import { knowledgeWorkerTestToken } from "../../../scripts/e2e-environment.mjs";
import { expect, expectAccessible, localDatabase, test } from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

const ownerAUserId = "a1111111-1111-4111-8111-111111111111";
const evidenceDir = "docs/evidence/P3.5/screenshots";

async function expectNoOverflow(page: Page) {
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    ),
  ).toBe(false);
}

const step = (page: Page, name: string) =>
  page.getByRole("region", { name: new RegExp(`^\\d\\. ${name}$`) });

async function createSite(page: Page, siteName: string) {
  await page.getByRole("radio", { name: /B2B software/ }).check();
  await page.getByLabel("Site name").fill(siteName);
  await page.getByLabel("Website hostname").fill("www.p35-onboarding.test");
  await page.getByRole("button", { name: "Create site" }).click();
  await expect(page.getByRole("status")).toContainText("Site created");
}

test("an empty workspace reaches its first publish through the checklist, and a pack clones independently", async ({
  page,
  context,
}) => {
  test.setTimeout(180_000);
  const database = localDatabase();
  const organizationId = randomUUID();
  const suffix = organizationId.slice(0, 8);
  expect(
    (
      await database.from("organizations").insert({
        id: organizationId,
        name: "Onboarding Empty Internal",
        public_name: "Onboarding Empty",
        slug: `onboarding-empty-${suffix}`,
      })
    ).error,
  ).toBeNull();
  expect(
    (
      await database.from("memberships").insert({
        organization_id: organizationId,
        user_id: ownerAUserId,
        role: "owner",
      })
    ).error,
  ).toBeNull();
  try {
    await context.addCookies([
      {
        name: "cael-active-organization",
        value: organizationId,
        url: test.info().project.use.baseURL ?? "",
      },
    ]);
    await mkdir(evidenceDir, { recursive: true });

    // Empty state at 375px.
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/app/onboarding");
    await expect(
      page.getByRole("heading", { name: "Launch checklist" }),
    ).toBeVisible();
    await expect(page.getByText("No onboarding checklist yet.")).toBeVisible();
    await expectAccessible(page);
    await expectNoOverflow(page);
    await page.screenshot({
      path: `${evidenceDir}/onboarding-empty-375.png`,
      fullPage: true,
    });

    // Error state: an invalid hostname is refused and nothing is created.
    await page.getByLabel("Site name").fill("Bad host");
    await page.getByLabel("Website hostname").fill("not a host");
    await page.getByRole("button", { name: "Create site" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "hostname" }),
    ).toBeVisible();

    await createSite(page, "P35 Launch Site");
    const siteId = new URL(page.url()).searchParams.get("site") ?? "";
    expect(siteId).toMatch(/^[0-9a-f-]{36}$/);
    await expect(step(page, "Publish")).toContainText("Locked");
    await expect(step(page, "Agent draft")).toContainText("Locked");

    // Knowledge: queue demo data, ingest, approve.
    await step(page, "Approved knowledge")
      .getByRole("button", { name: "Add knowledge" })
      .click();
    await expect(page.getByRole("status")).toContainText("queued");
    let processed = false;
    for (let attempt = 0; attempt < 5 && !processed; attempt += 1) {
      const response = await page.request.post("/api/internal/ingestion", {
        headers: { authorization: `Bearer ${knowledgeWorkerTestToken}` },
      });
      expect(response.ok()).toBe(true);
      processed = Boolean((await response.json()).processed);
    }
    expect(processed).toBe(true);
    await page.reload();
    await step(page, "Approved knowledge")
      .getByRole("button", { name: "Approve" })
      .click();
    await expect(page.getByRole("status")).toContainText("Knowledge approved");

    await step(page, "Agent draft")
      .getByRole("button", { name: "Save agent draft" })
      .click();
    await expect(page.getByRole("status")).toContainText("Agent draft saved");
    await step(page, "Lead form")
      .getByRole("button", { name: "Publish lead form" })
      .click();
    await expect(page.getByRole("status")).toContainText("Lead form published");
    await step(page, "Instant result")
      .getByRole("button", { name: "Publish instant result" })
      .click();
    await expect(page.getByRole("status")).toContainText("Instant result");

    // Routing: http is refused, https is stored. Keyboard-only submit.
    const route = step(page, "Routing and handoff");
    await route
      .getByLabel("Human handoff page (https)")
      .fill("http://insecure.test");
    await route.getByLabel("Human handoff page (https)").press("Enter");
    await expect(
      page.getByRole("alert").filter({ hasText: "https" }),
    ).toBeVisible();
    await step(page, "Routing and handoff")
      .getByLabel("Human handoff page (https)")
      .fill("https://www.p35-onboarding.test/iletisim");
    await step(page, "Routing and handoff")
      .getByLabel("Human handoff page (https)")
      .press("Enter");
    await expect(page.getByRole("status")).toContainText("Routing");
    await expect(step(page, "Publish")).toContainText("Locked");

    await step(page, "Preview test")
      .getByRole("button", { name: "Run preview" })
      .click();
    await expect(page.getByRole("status")).toContainText("Preview stored");
    await expect(step(page, "Preview test")).toContainText("Passed");

    await step(page, "Publish")
      .getByRole("button", { name: "Publish agent" })
      .click();
    await expect(page.getByRole("status")).toContainText("Published.");
    await expect(page.getByText("8 of 8 complete")).toBeVisible();

    const { data: agent } = await database
      .from("agents")
      .select("published_version_id, draft_version_id")
      .eq("site_id", siteId)
      .single();
    const { data: run } = await database
      .from("onboarding_runs")
      .select("status, published_agent_version_id, template_key")
      .eq("site_id", siteId)
      .single();
    const { count: evidence } = await database
      .from("onboarding_preview_evidence")
      .select("id", { count: "exact", head: true })
      .eq("site_id", siteId)
      .eq("passed", true);
    expect(agent?.published_version_id).toBeTruthy();
    expect(agent?.draft_version_id).toBeNull();
    expect(run).toMatchObject({
      status: "published",
      template_key: "b2b_saas",
      published_agent_version_id: agent?.published_version_id,
    });
    expect(evidence).toBe(1);

    await page.setViewportSize({ width: 1440, height: 1000 });
    await expectAccessible(page);
    await expectNoOverflow(page);
    await page.screenshot({
      path: `${evidenceDir}/onboarding-published-1440.png`,
      fullPage: true,
    });

    // Template clone: the same pack starts a second, independent site.
    await page.goto("/app/onboarding");
    await createSite(page, "P35 Clone Site");
    const cloneId = new URL(page.url()).searchParams.get("site") ?? "";
    expect(cloneId).not.toBe(siteId);
    await expect(page.getByText("1 of 8 complete")).toBeVisible();
    await expect(
      step(page, "Approved knowledge").getByText("No knowledge source yet."),
    ).toBeVisible();
    const { count: cloneAgents } = await database
      .from("agents")
      .select("id", { count: "exact", head: true })
      .eq("site_id", cloneId);
    expect(cloneAgents).toBe(0);
  } finally {
    await context.clearCookies({ name: "cael-active-organization" });
    expect(
      (
        await database
          .from("memberships")
          .delete()
          .eq("organization_id", organizationId)
          .eq("user_id", ownerAUserId)
      ).error,
    ).toBeNull();
  }
});
