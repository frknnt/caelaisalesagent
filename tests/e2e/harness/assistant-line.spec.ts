import { mkdir } from "node:fs/promises";

import {
  expect,
  expectAccessible,
  localDatabase,
  signIn,
  tenantAId,
  test,
} from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

const evidence = "docs/evidence/assistant-line";

async function setLine(line: "universal" | "ecommerce" | "hospitality" | null) {
  const { error } = await localDatabase()
    .from("organizations")
    .update({
      assistant_line: line,
      assistant_line_set_at: line ? new Date().toISOString() : null,
    })
    .eq("id", tenantAId);
  expect(error).toBeNull();
}

async function storedLine() {
  const { data } = await localDatabase()
    .from("organizations")
    .select("assistant_line")
    .eq("id", tenantAId)
    .single();
  return data?.assistant_line ?? null;
}

const noHorizontalScroll = (page: import("@playwright/test").Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );

test.describe.serial("assistant line", () => {
  test.beforeEach(() => setLine(null));
  // The seed answers the question for Tenant A; leave it that way.
  test.afterAll(() => setLine("universal"));

  for (const width of [375, 1440])
    test(`first visit asks once and shapes the panel at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({
        width,
        height: width === 375 ? 812 : 1000,
      });
      await page.goto("/app/overview");
      const dialog = page.getByRole("dialog", {
        name: "Asistanınız ne için?",
      });
      await expect(dialog).toBeVisible();
      // No free plan: Cael staff assign it (ADR-20261215).
      await expect(dialog.getByText(/Planınızı Cael ekibi atar/)).toBeVisible();
      await expect(
        dialog.getByText(/ücretsiz|Kredi kartı gerekmez/i),
      ).toHaveCount(0);
      await expect(dialog.getByText("Planlanan")).toHaveCount(3);
      expect(await noHorizontalScroll(page)).toBe(false);
      await expectAccessible(page);
      await mkdir(`${evidence}`, { recursive: true });
      await page.screenshot({
        path: `${evidence}/dialog-${width}.png`,
        fullPage: false,
      });

      // Keyboard: focus starts inside, Escape postpones, a reminder stays.
      await page.keyboard.press("Tab");
      expect(
        await dialog.evaluate((node) => node.contains(document.activeElement)),
      ).toBe(true);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(
        page.getByRole("heading", { name: "Asistanınız ne için?" }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Genel için önerilen adımlar" }),
      ).toBeVisible();
      expect(await storedLine()).toBeNull();

      // Still unanswered: the next visit asks again. Choose with the keyboard.
      await page.reload();
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: /E-ticareti seç/ }).focus();
      await page.keyboard.press("Enter");

      // The plans of the chosen line come next, without made-up prices.
      await expect(page).toHaveURL(/\/app\/plans$/);
      await expect(
        page.getByRole("heading", { level: 1, name: "Planlar" }),
      ).toBeVisible();
      await expect(
        page.getByRole("region", { name: "E-ticaret hattında temsilciniz" }),
      ).toBeVisible();
      await expect(page.getByRole("radiogroup")).toHaveCount(0);
      await expect(
        page.getByRole("heading", { name: "Planlar teklifle belirlenir" }),
      ).toBeVisible();
      await expect(page.getByText(/Ücretsiz|Yakında|Build/i)).toHaveCount(0);
      expect(await noHorizontalScroll(page)).toBe(false);
      await expectAccessible(page);
      await page.screenshot({
        path: `${evidence}/plans-ecommerce-${width}.png`,
        fullPage: true,
      });
      await page.getByRole("link", { name: /Genel bakışa dön/ }).click();
      await expect(page).toHaveURL(/\/app\/overview$/);
      await expect(dialog).toHaveCount(0);
      await expect(
        page.getByRole("heading", { name: "E-ticaret için önerilen adımlar" }),
      ).toBeVisible();
      const integrations = page.getByRole("region", {
        name: "Entegrasyonlar",
      });
      await expect(integrations.getByText("Shopify")).toBeVisible();
      await expect(integrations.getByText("Planlanan").first()).toBeVisible();
      await expect.poll(storedLine).toBe("ecommerce");

      await page.reload();
      await expect(dialog).toHaveCount(0);
      expect(await noHorizontalScroll(page)).toBe(false);
      await expectAccessible(page);
      await page.screenshot({
        path: `${evidence}/overview-ecommerce-${width}.png`,
        fullPage: true,
      });
    });

  test("the choice changes later from Hesap › İşletme türü", async ({
    page,
  }) => {
    await setLine("ecommerce");
    await page.goto("/app/business");
    await expect(
      page.getByRole("heading", { level: 1, name: "İşletme türü" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Şu anki seçim" }),
    ).toBeDisabled();
    await page.getByRole("button", { name: /Konaklamayı seç/ }).click();
    await expect(page.getByRole("status")).toContainText("Konaklama seçildi");
    await expect.poll(storedLine).toBe("hospitality");
    await expect(
      page.getByRole("region", { name: "Entegrasyonlar" }).getByText("Mews"),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Şablon paketleri" }),
    ).toContainText("planlanıyor");
    // The page head settles after the server action; axe needs the title.
    await expect(page).toHaveTitle(/İşletme türü/);
    await expectAccessible(page);
    await page.screenshot({
      path: `${evidence}/business-hospitality.png`,
      fullPage: true,
    });

    await page.goto("/app/overview");
    await expect(
      page.getByRole("heading", { name: "Konaklama için önerilen adımlar" }),
    ).toBeVisible();
    await expect(
      page.getByRole("dialog", { name: "Asistanınız ne için?" }),
    ).toHaveCount(0);
  });

  test("a viewer is never asked and cannot change the line", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    });
    const page = await context.newPage();
    await page.goto("/login");
    await signIn(page, "member-a@example.test");
    await expect(page).toHaveURL(/\/app$/);
    await page.goto("/app/overview");
    await expect(
      page.getByRole("heading", { name: "Genel için önerilen adımlar" }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Bağlantı durumu" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("dialog", { name: "Asistanınız ne için?" }),
    ).toHaveCount(0);
    await page.goto("/app/business");
    await expect(page.getByRole("note")).toContainText(
      "yalnız çalışma alanı sahibi veya yöneticisi",
    );
    await expect(page.getByRole("button", { name: /seç/ })).toHaveCount(0);
    expect(await storedLine()).toBeNull();
    await context.close();
  });

  test("a workspace without an agent gets one way forward at 375px", async ({
    browser,
  }) => {
    // Tenant B has no agent in the seed; its line is answered there.
    const context = await browser.newContext({
      storageState: { cookies: [], origins: [] },
      viewport: { width: 375, height: 812 },
    });
    const page = await context.newPage();
    await page.goto("/login");
    await signIn(page, "owner-b@example.test");
    await expect(page).toHaveURL(/\/app$/);
    await expect(
      page.getByRole("heading", { name: "İlk temsilcinizi kuralım" }),
    ).toBeVisible();
    const subscription = page.getByRole("region", { name: "Abonelik" });
    await expect(subscription.getByText("Kullanılan temsilci")).toBeVisible();
    await expect(page.getByText("Bu ay konuşma")).toHaveCount(0);
    expect(await noHorizontalScroll(page)).toBe(false);
    await expectAccessible(page);
    await page.screenshot({
      path: `${evidence}/first-agent-375.png`,
      fullPage: true,
    });
    await page.getByRole("button", { name: /İlk temsilcinizi kurun/ }).click();
    const create = page.getByRole("dialog", { name: "Yeni temsilci oluştur" });
    await expect(create).toBeVisible();
    // The wizard is the single setup path; no manual checklist is offered.
    await expect(
      create.getByRole("link", { name: /Manuel kurulum/ }),
    ).toHaveCount(0);
    await create.getByRole("link", { name: /Sihirbazla oluştur/ }).click();
    await expect(page).toHaveURL(/\/app\/setup$/);
    await page.goto("/app/overview");
    await expect(
      page
        .getByRole("region", { name: "Bağlantı durumu" })
        .getByText("Kurulmadı"),
    ).toHaveCount(3);
    expect(await noHorizontalScroll(page)).toBe(false);
    await expectAccessible(page);
    await context.close();
  });
});
