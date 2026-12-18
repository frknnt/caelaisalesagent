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
    await expect(page.getByText("Ajans → müşteri → site")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Çalışma alanını kopyala" }),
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
  await page.getByRole("combobox", { name: "Müşteri", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("combobox", { name: "Şablon", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Site adı")).toBeFocused();
  const siteName = `P3.1 browser ${Date.now()}`;
  await page.getByLabel("Site adı").fill(siteName);
  await page.getByRole("button", { name: "Çalışma alanını kopyala" }).click();
  await expect(
    page.getByText(`${siteName} · Yayında · Alan adı bekleniyor`),
  ).toBeVisible();
  const { data: site } = await localDatabase()
    .from("sites")
    .select("id")
    .eq("public_name", siteName)
    .single();
  expect(site?.id).toBeTruthy();
  try {
    const { data: clone } = await localDatabase()
      .from("site_template_clones")
      .select("source_version,clone_version")
      .eq("site_id", site?.id ?? "")
      .single();
    expect(clone).toMatchObject({ source_version: 1, clone_version: 1 });
  } finally {
    // A cloned site sorts ahead of the seed site in the agent and knowledge pickers.
    const archived = await localDatabase()
      .from("sites")
      .update({ is_active: false })
      .eq("id", site!.id)
      .eq("public_name", siteName)
      .select("is_active")
      .single();
    expect(archived.error).toBeNull();
    expect(archived.data?.is_active).toBe(false);
  }
});
