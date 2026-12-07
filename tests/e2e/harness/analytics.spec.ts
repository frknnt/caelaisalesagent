import { mkdir } from "node:fs/promises";

import { expect, expectAccessible, test } from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

for (const width of [375, 1440])
  test(`analytics traces the raw lead journey at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 1000 });
    await page.goto("/app/analytics");
    await expect(
      page.getByRole("heading", { name: "Lead journey report" }),
    ).toBeVisible();
    await expect(page.getByText("view · page · winter-demo")).toBeVisible();
    await expect(page.getByText("route · inline · winter-demo")).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Monthly summary" }).getByText("100%"),
    ).toBeVisible();
    await expectAccessible(page);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      ),
    ).toBe(false);
    await mkdir("docs/evidence/P3.2/screenshots", { recursive: true });
    await page.screenshot({
      path: `docs/evidence/P3.2/screenshots/analytics-${width}.png`,
      fullPage: true,
    });
  });

test("monthly report supports keyboard filters, empty range, timezone and CSV", async ({
  page,
}) => {
  await page.goto("/app/analytics");
  // focus() does not wait for visibility; a streamed form that is not
  // revealed yet cannot take focus and Tab would start from the page top.
  await expect(page.getByLabel("Timezone")).toBeVisible();
  await page.getByLabel("Timezone").focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Update report" }),
  ).toBeFocused();
  await page.getByLabel("Timezone").selectOption("UTC");
  await page.getByLabel("Month", { exact: true }).fill("2000-01");
  await page.getByRole("button", { name: "Update report" }).click();
  await expect(page.getByText("No events in this date range.")).toBeVisible();
  await page.goto("/app/analytics");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export CSV" }).click();
  expect((await download).suggestedFilename()).toMatch(
    /^cael-analytics-\d{4}-\d{2}\.csv$/,
  );
});

test("invalid timezone fails safely without changing events", async ({
  page,
}) => {
  await page.goto("/app/analytics?timezone=Mars%2FOlympus");
  await expect(
    page.getByRole("heading", { name: "Analytics unavailable" }),
  ).toBeVisible();
  await expect(page.getByText("No events were changed.")).toBeVisible();
});
