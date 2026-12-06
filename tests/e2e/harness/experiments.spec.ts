import { mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";

import { expect, expectAccessible, test } from "../support";
import { localDatabase, tenantAId } from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

const siteId = "a0000000-0000-4000-8000-000000000101";

/** Creates and starts a uniquely keyed experiment through the service RPCs. */
async function startedExperiment(prefix: string, minSample: number) {
  const database = localDatabase();
  const suffix = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  const key = `${prefix}-${suffix}`;
  const name = `E2E ${prefix} ${suffix}`;
  const { data: id, error } = await database.rpc("create_experiment", {
    p_organization_id: tenantAId,
    p_site_id: siteId,
    p_experiment_key: key,
    p_name: name,
    p_target_field_key: `q-${key}`,
    p_primary_metric: "qualified",
    p_min_sample_per_variant: minSample,
    p_variants: [
      {
        key: "control",
        name: "Current question",
        isControl: true,
        weight: 5000,
      },
      {
        key: "short",
        name: "Short copy",
        weight: 5000,
        config: { label: "Budget?" },
      },
    ],
  });
  expect(error).toBeNull();
  const started = await database.rpc("start_experiment", {
    p_experiment_id: id as string,
  });
  expect(started.error).toBeNull();
  return { database, id: id as string, name };
}

async function assign(
  database: ReturnType<typeof localDatabase>,
  experimentId: string,
  sessionId: string,
) {
  const { data, error } = await database.rpc("assign_experiment_variant", {
    p_organization_id: tenantAId,
    p_site_id: siteId,
    p_session_id: sessionId,
    p_experiment_id: experimentId,
  });
  expect(error).toBeNull();
  return data![0]!;
}

for (const width of [375, 1440])
  test(`experiments warn on low sample at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 1000 });
    await page.goto("/app/experiments");
    await expect(
      page.getByRole("heading", { name: "Experiments", exact: true }),
    ).toBeVisible();
    const card = page.getByRole("region", { name: "Budget question copy" });
    await expect(card.getByText("Low sample.")).toBeVisible();
    await expect(
      card.getByText("Publishing a winner unlocks when every variant reaches"),
    ).toBeVisible();
    await expect(
      card.getByText(/Confidence note: Sample is below the minimum/),
    ).toBeVisible();
    await expect(
      card.getByRole("button", { name: "Publish winner" }),
    ).toHaveCount(0);
    await expectAccessible(page);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      ),
    ).toBe(false);
    await mkdir("docs/evidence/P5.2/screenshots", { recursive: true });
    await page.screenshot({
      path: `docs/evidence/P5.2/screenshots/experiments-${width}.png`,
      fullPage: true,
    });
  });

test("one visitor keeps one variant and the winner needs human approval", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const { database, id, name } = await startedExperiment("approve", 30);
  const sticky = randomUUID();
  const first = await assign(database, id, sticky);
  expect((await assign(database, id, sticky)).variant_key).toBe(
    first.variant_key,
  );
  for (let batch = 0; batch < 6; batch += 1)
    await Promise.all(
      Array.from({ length: 20 }, () => assign(database, id, randomUUID())),
    );

  await page.goto("/app/experiments");
  const card = page.getByRole("region", { name });
  await expect(card.getByText("Low sample.")).toHaveCount(0);
  const form = card.getByRole("form", { name: `Publish a winner for ${name}` });
  await form
    .getByLabel("Winner to publish")
    .selectOption({ label: "Short copy" });
  await form
    .getByLabel("Decision note")
    .fill("Reviewed interval and confidence note with the team");
  await form
    .getByLabel(
      "I read the confidence note and accept that this result is an estimate.",
    )
    .check();
  await form.getByRole("button", { name: "Publish winner" }).click();
  await expect(card.getByText("Winner published")).toBeVisible();
  await expect(card.getByText("Published winner:")).toBeVisible();

  const served = await assign(database, id, randomUUID());
  expect(`${served.serve_reason}:${served.variant_key}`).toBe(
    "published:short",
  );
});

test("pause and rollback serve the current question", async ({ page }) => {
  const { database, id, name } = await startedExperiment("rollback", 100);
  await assign(database, id, randomUUID());
  await page.goto("/app/experiments");
  const card = page.getByRole("region", { name });
  await card.getByRole("button", { name: "Pause experiment" }).click();
  await expect(
    card.getByText("Paused – visitors see the current question"),
  ).toBeVisible();
  const paused = await assign(database, id, randomUUID());
  expect(`${paused.serve_reason}:${paused.variant_key}`).toBe("paused:control");
  await card.getByLabel("Rollback reason").fill("Copy confused visitors");
  await card
    .getByRole("button", { name: "Roll back to current question" })
    .click();
  await expect(
    card.getByText("Rolled back – visitors see the current question"),
  ).toBeVisible();
  await expect(
    card.getByText("Rollback reason: Copy confused visitors"),
  ).toBeVisible();
  const rolledBack = await assign(database, id, randomUUID());
  expect(rolledBack.serve_reason).toBe("rolled_back");
});
