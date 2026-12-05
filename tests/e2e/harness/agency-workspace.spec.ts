import { mkdir } from "node:fs/promises";

import { expect, expectAccessible, localDatabase, test } from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

for (const width of [375, 1440]) {
  test(`agency portfolio is accessible and responsive at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 1000 });
    await page.goto("/app/portfolio");
    await expect(
      page.getByRole("heading", { name: "Tenant A Internal" }),
    ).toBeVisible();
    await expect(page.getByText("Agency → client → site")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Clone workspace" }),
    ).toBeVisible();
    await expectAccessible(page);
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
    await mkdir("docs/evidence/P3.1/screenshots", { recursive: true });
    await page.screenshot({
      path: `docs/evidence/P3.1/screenshots/portfolio-${width}.png`,
      fullPage: true,
    });
  });
}

test("agency owner clones an independent client workspace with keyboard controls", async ({
  page,
}) => {
  await page.goto("/app/portfolio");
  await page.getByRole("combobox", { name: "Client", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("combobox", { name: "Template", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Site name")).toBeFocused();
  const siteName = `P3.1 browser ${Date.now()}`;
  await page.getByLabel("Site name").fill(siteName);
  await page.getByRole("button", { name: "Clone workspace" }).click();
  await expect(
    page.getByText(`${siteName} · Live · Domain pending`),
  ).toBeVisible();
  const { data: site } = await localDatabase()
    .from("sites")
    .select("id")
    .eq("public_name", siteName)
    .single();
  const { data: clone } = await localDatabase()
    .from("site_template_clones")
    .select("source_version,clone_version")
    .eq("site_id", site?.id ?? "")
    .single();
  expect(clone).toMatchObject({ source_version: 1, clone_version: 1 });
});
