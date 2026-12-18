import { mkdir } from "node:fs/promises";

import {
  expect,
  expectAccessible,
  localDatabase,
  signIn,
  tenantAId,
  test,
} from "../support";
import { createKeyA, revokeKey } from "../widget/widget-support";

const evidence = "docs/evidence/assistant-menu";
const inviteEmail = "menu-invite@example.test";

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

async function clearInvites() {
  const { error } = await localDatabase()
    .from("organization_invitations")
    .delete()
    .eq("organization_id", tenantAId)
    .eq("email", inviteEmail);
  expect(error).toBeNull();
}

test.describe("assistant menu and new assistant pages", () => {
  test.beforeAll(async () => {
    await mkdir(evidence, { recursive: true });
    await clearInvites();
  });
  test.afterAll(clearInvites);

  test("the menu reaches every assistant page by keyboard", async ({
    page,
  }) => {
    await login(page, "owner-a@example.test");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/app/knowledge");

    const summary = page.getByLabel(/Asistan menüsü/);
    await summary.focus();
    await page.keyboard.press("Enter");
    const menu = page.getByRole("navigation", { name: "Asistan sayfaları" });
    // Setup is the wizard, not a menu page; an owner sees the inbox too.
    await expect(menu.getByRole("link")).toHaveCount(10);
    await expect(menu.getByRole("link", { name: "Eğitim" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(menu.getByRole("link", { name: "Kurulum" })).toHaveCount(0);
    await page.screenshot({ path: `${evidence}/menu-1440.png` });

    await menu.getByRole("link", { name: "Analiz" }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/app\/analytics/);
    await expect(menu).toBeHidden();
    // Seed domains are verified, but a live install key is not guaranteed.
    const key = await createKeyA();
    try {
      await page.goto("/app/deploy?site=a0000000-0000-4000-8000-000000000101");
      await expect(page.getByText("tenant-a.example.test")).toBeVisible();
      await expect(page.getByText("Doğrulandı").first()).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Kodu kopyala" }).first(),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", {
          name: "Paylaşılabilir test bağlantısı ve QR kod",
        }),
      ).toBeVisible();
      await expectAccessible(page);
    } finally {
      await revokeKey(key.id);
    }

    for (const [path, heading] of [
      ["/app/search-widget", "Arama widget'ı"],
      ["/app/connections", "Bağlantılar"],
    ] as const) {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { name: heading, level: 1 }),
      ).toBeVisible();
      await expect(page.getByText("Henüz bağlı değil").first()).toBeVisible();
      await expectAccessible(page);
    }
  });

  test("an owner invites, sees the link and revokes; a viewer only reads", async ({
    page,
  }) => {
    await login(page, "owner-a@example.test");
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/app/team");
    await expect(
      page.getByRole("heading", { name: "Ekip", level: 1 }),
    ).toBeVisible();

    await page.getByLabel("E-posta").fill("bozuk");
    await page.getByRole("button", { name: "Davet gönder" }).click();
    // The browser stops an invalid address before it reaches the server.
    await expect(page.getByText(/invite\//)).toHaveCount(0);

    await page.getByLabel("E-posta").fill(inviteEmail);
    await page.getByLabel("Rol", { exact: true }).selectOption("sales");
    await page.getByRole("button", { name: "Davet gönder" }).click();
    await expect(page.getByText(/\/invite\/[0-9a-f-]{36}/)).toBeVisible();
    await expect(
      page.getByRole("listitem").filter({ hasText: inviteEmail }),
    ).toBeVisible();
    expect(await overflows(page)).toBe(false);
    await page.screenshot({ path: `${evidence}/team-375.png`, fullPage: true });
    await expectAccessible(page);

    await page
      .getByRole("button", { name: `${inviteEmail} davetini geri al` })
      .click();
    await expect(
      page.getByRole("listitem").filter({ hasText: inviteEmail }),
    ).toHaveCount(0);

    await login(page, "member-a@example.test");
    await page.goto("/app/team");
    await expect(
      page.getByText(/Ekibi yalnız sahip ve yöneticiler yönetir/),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Davet gönder" }),
    ).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Rolü kaydet" })).toHaveCount(
      0,
    );
  });

  test("danger zone refuses a wrong confirmation and hides purge from non-owners", async ({
    page,
  }) => {
    await login(page, "owner-a@example.test");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/app/danger-zone");
    await expect(
      page.getByRole("heading", { name: "Tehlikeli bölge", level: 1 }),
    ).toBeVisible();
    const before = await localDatabase()
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", tenantAId);

    await page.getByLabel(/Onaylamak için site adını yazın/).fill("yanlış ad");
    await page
      .getByRole("button", { name: "Konuşma geçmişini şimdi sil" })
      .click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Site adı eşleşmedi" }),
    ).toBeVisible();
    const after = await localDatabase()
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", tenantAId);
    expect(after.count).toBe(before.count);
    await page.screenshot({
      path: `${evidence}/danger-1440.png`,
      fullPage: true,
    });
    await expectAccessible(page);

    await login(page, "member-a@example.test");
    await page.goto("/app/danger-zone");
    await expect(
      page.getByText("Toplu silmeyi yalnız çalışma alanı sahibi yapabilir."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Konuşma geçmişini şimdi sil" }),
    ).toHaveCount(0);
    expect(
      await page
        .getByLabel("Konuşma geçmişi saklama süresi (gün)")
        .evaluate((input) => input.matches(":disabled")),
    ).toBe(true);
  });
});
