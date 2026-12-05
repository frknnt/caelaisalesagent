import { mkdir } from "node:fs/promises";

import { expect, expectAccessible, localDatabase, test } from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

const orgA = "a0000000-0000-4000-8000-000000000001";

test("pilot page: empty state, one registered test site and an honest report", async ({
  page,
}) => {
  const database = localDatabase();
  await database.from("pilot_sites").delete().eq("organization_id", orgA);
  try {
    await mkdir("docs/evidence/P4.3/screenshots", { recursive: true });
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 1000 });
      await page.goto("/app/pilot");
      await expect(page.getByTestId("empty-state")).toBeVisible();
      await expect(page.getByTestId("closure-state")).toContainText(
        "Exit criteria not met: 0/10 gercek pilot site",
      );
      await expectAccessible(page);
      await page.screenshot({
        path: `docs/evidence/P4.3/screenshots/pilot-empty-${width}.png`,
        fullPage: true,
      });
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/app/pilot");
    await page.getByLabel("Evidence kind").selectOption("internal_test");
    await page.getByRole("button", { name: "Register site" }).click();
    await expect(page.getByRole("status")).toContainText(
      "Pilot site registered.",
    );
    await expect(
      page.getByText("internal test (not pilot evidence)"),
    ).toBeVisible();
    await expect(page.getByTestId("closure-state")).toContainText(
      "0/10 gercek pilot site",
    );
    // An internal test site never raises the real-site count.
    await expect(
      page.getByText("Internal test sites", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(/No data yet|Sample too small/).first(),
    ).toBeVisible();
    await expectAccessible(page);
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 1000 });
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        ),
      ).toBe(false);
      await page.screenshot({
        path: `docs/evidence/P4.3/screenshots/pilot-site-${width}.png`,
        fullPage: true,
      });
    }
  } finally {
    await database.from("pilot_sites").delete().eq("organization_id", orgA);
  }
});
