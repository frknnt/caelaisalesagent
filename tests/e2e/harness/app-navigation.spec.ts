import { expect, expectAccessible, test } from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

const hasHorizontalOverflow = (page: import("@playwright/test").Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );

test("desktop rail exposes section pages by pointer and keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/app/appearance");

  const rail = page.getByRole("navigation", { name: "Çalışma alanı" });
  const representative = rail.getByRole("link", {
    name: "Temsilci",
    exact: true,
  });
  const appearance = rail.getByRole("link", { name: "Görünüm" });

  await representative.hover();
  await expect(appearance).toBeVisible();
  await expect(appearance).toHaveAttribute("aria-current", "page");
  await expect(
    rail.getByRole("link", { name: "Potansiyel müşteriler" }),
  ).toBeAttached();

  await representative.focus();
  await expect(appearance).toBeVisible();
  const settingsNav = page.getByRole("navigation", {
    name: "Temsilci",
    exact: true,
  });
  await expect(
    settingsNav.getByRole("link", { name: "Görünüm" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    settingsNav.getByRole("link", { name: "Rol ve davranış" }),
  ).toBeVisible();
  expect(await hasHorizontalOverflow(page)).toBe(false);
  await expectAccessible(page);
});

test("mobile keeps section navigation and tabs reachable without overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/app/appearance");

  const workspaceNav = page
    .getByRole("navigation", { name: "Çalışma alanı" })
    .filter({ visible: true });
  await expect(
    workspaceNav.getByRole("link", { name: "Temsilci", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Temsilci" })
      .getByRole("link", { name: "Görünüm" }),
  ).toHaveAttribute("aria-current", "page");
  const settingsNav = page.getByRole("navigation", {
    name: "Temsilci",
    exact: true,
  });
  await expect(settingsNav).toBeVisible();
  await settingsNav.getByRole("link", { name: "Formlar" }).focus();
  await expect(
    settingsNav.getByRole("link", { name: "Formlar" }),
  ).toBeFocused();
  expect(await hasHorizontalOverflow(page)).toBe(false);
  await expectAccessible(page);
});
