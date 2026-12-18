import { randomUUID } from "node:crypto";

import {
  expect,
  expectAccessible,
  localDatabase,
  ownerAState,
  tenantAId,
  test,
} from "../support";

test.use({ storageState: ownerAState });

for (const width of [375, 1440]) {
  test(`F03 isolated setup preview at ${width}px`, async ({ page }) => {
    test.setTimeout(60_000);
    const db = localDatabase();
    const name = `Deneme ${randomUUID().slice(0, 12)}`;
    const hours = width === 375 ? "09:00–18:00" : "10:00–19:00";
    const removeFixture = async () => {
      const { error } = await db
        .from("sites")
        .delete()
        .eq("organization_id", tenantAId)
        .eq("name", name);
      expect(error).toBeNull();
    };
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/app/setup");
    await page
      .getByRole("button", { name: "Metin veya SSS ile oluşturun" })
      .click();
    await page.getByLabel("İşletme adı").fill(name);
    await page
      .getByLabel("İşletmenizi anlatın")
      .fill(`Çalışma saatlerimiz hafta içi ${hours} arasındadır.`);
    const input = page.getByLabel("Deneme mesajı");
    const chat = page.getByRole("list", { name: "Deneme sohbeti" });
    const turns = chat.getByRole("listitem");
    const ask = async (message: string) => {
      await input.fill(message);
      await input.press("Enter");
    };
    try {
      await page.getByRole("button", { name: "Temsilcimi oluştur" }).click();
      await expect(page).toHaveURL(/step=personality/);
      const site = new URL(page.url()).searchParams.get("site")!;
      await page.getByLabel("İşletme açıklaması").fill("");
      await page.getByRole("button", { name: "Kaydet ve devam et" }).click();
      await expect(page).toHaveURL(/step=look/);
      await page
        .getByRole("button", { name: "İyi görünüyor, deneyelim" })
        .click();
      await expect(page).toHaveURL(/step=launch/);
      await expect(
        page.getByText(
          "Önizleme: taslak ayarlarla, onaylı bilgiden yanıt verir.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(turns).toHaveCount(0);
      const send = page.getByRole("button", { name: "Gönder", exact: true });
      await expect(send).toBeDisabled();
      // Pause only the first real server action to inspect its pending UI.
      let resume!: () => void;
      const gate = new Promise<void>((resolve) => {
        resume = resolve;
      });
      await page.route("**/app/setup?*", async (route) => {
        if (route.request().method() === "POST") await gate;
        await route.continue();
      });
      try {
        await ask("Çalışma saatleriniz nedir?");
        await expect(chat.getByText(/Yanıt hazırlanıyor/)).toBeVisible();
        await expect(send).toBeDisabled();
      } finally {
        resume();
      }
      await expect(turns.nth(1)).toContainText(hours, { timeout: 15_000 });
      await ask("3'lü kanepenin fiyatı ne kadar?");
      await expect(turns.nth(3)).toContainText(
        /kaynak|bilgi|doğrula|temsilci|destek/i,
      );
      await expect(turns.nth(3)).not.toContainText(hours);
      await ask("Bir insanla görüşmek istiyorum");
      await expect(turns.nth(5)).toContainText("İnsan desteği");
      await expect(turns.nth(5)).toContainText("gerçek bir devir yapılmadı");
      await expect(turns).toHaveCount(6);
      await expectAccessible(page);
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: `test-results/screens/f03-${width}.png`,
        fullPage: true,
      });
      const conversations = await db
        .from("conversations")
        .select("id")
        .eq("site_id", site);
      expect(conversations.error).toBeNull();
      expect(conversations.data).toEqual([]);
      const source = await db
        .from("knowledge_sources")
        .select("publication_status")
        .eq("site_id", site)
        .single();
      expect(source.error).toBeNull();
      expect(source.data?.publication_status).toBe("draft");
    } finally {
      await removeFixture();
    }
    // The open page now refers to a removed draft. No stale content may be returned.
    await ask("Çalışma saatleriniz nedir?");
    await expect(page.locator('p[role="alert"]')).toBeVisible();
    await expect(turns).toHaveCount(7);
    await page.screenshot({
      path: `test-results/screens/f03-error-${width}.png`,
      fullPage: true,
    });
  });
}
