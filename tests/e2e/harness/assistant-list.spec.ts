import { mkdir } from "node:fs/promises";

import { expect, expectAccessible, signIn, test } from "../support";

const siteA = "a0000000-0000-4000-8000-000000000101";
const evidence = "docs/evidence/assistant-list";

async function login(page: import("@playwright/test").Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await signIn(page, email);
  await page.waitForURL(/\/app/);
}

const overflows = (page: import("@playwright/test").Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );

test.describe("overview assistant list", () => {
  test.beforeAll(async () => {
    await mkdir(evidence, { recursive: true });
  });

  for (const width of [375, 1440])
    test(`an owner sees the assistants and the plan room at ${width}px`, async ({
      page,
    }) => {
      await login(page, "owner-a@example.test");
      await page.setViewportSize({
        width,
        height: width === 375 ? 812 : 1000,
      });
      await page.goto("/app");
      const dialog = page.getByRole("dialog", { name: "Asistanınız ne için?" });
      if (await dialog.isVisible()) await page.keyboard.press("Escape");

      await expect(page.locator("[data-app-shell]")).toHaveAttribute(
        "data-shell-mode",
        "hub",
      );
      await expect(
        page.getByRole("navigation", { name: "Çalışma alanı" }),
      ).toHaveCount(0);

      const list = page.getByRole("region", { name: "Temsilcilerim" });
      await expect(list).toBeVisible();
      await expect(list.getByText(/^Temsilciler · \d/)).toBeVisible();
      const tile = list.locator(`a[href="/app/overview?site=${siteA}"]`);
      await expect(tile).toBeVisible();

      // Either the plan has room (enabled create tile) or it is full (upgrade tile).
      const create = list.getByRole("button", { name: /Yeni temsilci/ });
      const upgrade = list.getByRole("link", { name: /Planları gör/ });
      await expect(create.or(upgrade).first()).toBeVisible();
      if ((await create.isVisible()) && (await create.isEnabled())) {
        await create.focus();
        await page.keyboard.press("Enter");
        const createDialog = page.getByRole("dialog", {
          name: "Yeni temsilci oluştur",
        });
        await expect(createDialog).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(createDialog).toBeHidden();
      }

      expect(await overflows(page)).toBe(false);
      await page.screenshot({
        path: `${evidence}/overview-${width}.png`,
        fullPage: true,
      });
      await expectAccessible(page);

      await tile.click();
      await expect(page).toHaveURL(/\/app\/overview\?site=/);
      await expect(page.locator("[data-app-shell]")).toHaveAttribute(
        "data-shell-mode",
        "workspace",
      );
    });

  test("a viewer sees the assistants but no create tile", async ({ page }) => {
    await login(page, "member-a@example.test");
    await page.goto("/app");
    const list = page.getByRole("region", { name: "Temsilcilerim" });
    await expect(list).toBeVisible();
    await expect(
      list.locator(`a[href="/app/overview?site=${siteA}"]`),
    ).toBeVisible();
    await expect(
      list.getByRole("button", { name: /Yeni temsilci/ }),
    ).toHaveCount(0);
  });
});
