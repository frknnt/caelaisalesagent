import { mkdir } from "node:fs/promises";

import {
  expect,
  expectAccessible,
  localDatabase,
  signIn,
  test,
} from "../support";

// Tenant B has no agent in the seed; the wizard creates one and the cleanup
// below removes it so other suites still see a workspace without an agent.
const tenantBId = "b0000000-0000-4000-8000-000000000001";
const evidence = "docs/evidence/setup-wizard";

async function setLine(line: "universal" | "ecommerce" | "hospitality") {
  const { error } = await localDatabase()
    .from("organizations")
    .update({ assistant_line: line })
    .eq("id", tenantBId);
  expect(error).toBeNull();
}

async function removeWizardSites() {
  const db = localDatabase();
  const { data } = await db
    .from("assistant_setups")
    .select("site_id")
    .eq("organization_id", tenantBId);
  const ids = (data ?? []).map((row) => row.site_id);
  if (ids.length) await db.from("sites").delete().in("id", ids);
}

const overflows = (page: import("@playwright/test").Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );

test.describe.serial("setup wizard", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test.beforeAll(removeWizardSites);
  test.afterAll(async () => {
    await removeWizardSites();
    await setLine("universal");
  });

  for (const [line, width] of [
    ["ecommerce", 375],
    ["hospitality", 1440],
  ] as const)
    test(`${line} owner goes from platform to install code at ${width}px`, async ({
      page,
    }) => {
      await setLine(line);
      await removeWizardSites();
      await page.setViewportSize({ width, height: width === 375 ? 812 : 960 });
      await page.goto("/login");
      await signIn(page, "owner-b@example.test");
      await expect(page).toHaveURL(/\/app$/);
      await page.goto("/app/setup");
      await mkdir(evidence, { recursive: true });

      // Bilgi: the platform question of the line, then the website.
      const platform = line === "ecommerce" ? "ikas" : "HotelRunner";
      await expect(
        page.getByRole("heading", {
          name:
            line === "ecommerce"
              ? "Hangi mağaza platformunu kullanıyorsunuz?"
              : "Hangi rezervasyon sistemini kullanıyorsunuz?",
        }),
      ).toBeVisible();
      expect(await overflows(page)).toBe(false);
      await expectAccessible(page);
      await page.screenshot({
        path: `${evidence}/platform-${line}-${width}.png`,
      });
      await page.getByRole("button", { name: platform }).click();
      await expect(
        page.getByText("Doğrudan bağlantı planlanıyor"),
      ).toBeVisible();
      // Keyboard: an invalid address is refused without leaving the step.
      await page.getByLabel("Web sitenizin adresi").fill("http://insecure");
      await page.getByRole("button", { name: "Temsilcimi oluştur" }).click();
      await expect(
        page.getByRole("alert").filter({ hasText: "geçerli bir web sitesi" }),
      ).toBeVisible();
      await page
        .getByLabel("Web sitenizin adresi")
        .fill(`wizard-${line}.example.test`);
      await page.getByLabel("Web sitenizin adresi").press("Enter");

      // Kişilik: editable starting text that says it is an AI.
      await expect(page).toHaveURL(/step=personality/);
      await expect(page.getByLabel("Karşılama mesajı")).toHaveValue(
        /yapay zeka asistanıyım/,
      );
      await page.getByLabel("Başlatıcı 1").fill("Kargo ne zaman gelir?");
      // Nothing is queued for ingestion, so the cleanup leaves no work behind.
      await page.getByLabel("İşletme açıklaması").fill("");
      expect(await overflows(page)).toBe(false);
      await expectAccessible(page);
      await page.screenshot({
        path: `${evidence}/personality-${line}-${width}.png`,
        fullPage: true,
      });
      await page.getByRole("button", { name: "Kaydet ve devam et" }).click();

      // Görünüm.
      await expect(page).toHaveURL(/step=look/);
      await page.getByLabel("Renk #0f766e").check({ force: true });
      await page.getByLabel("Sol alt").check();
      await expectAccessible(page);
      await page
        .getByRole("button", { name: "İyi görünüyor, deneyelim" })
        .click();

      // Yayın: test with a starter, then the install code.
      await expect(page).toHaveURL(/step=launch/);
      await page.getByRole("button", { name: "Kargo ne zaman gelir?" }).click();
      await expect(
        page
          .getByRole("list", { name: "Deneme sohbeti" })
          .getByRole("listitem"),
      ).toHaveCount(2);
      expect(await overflows(page)).toBe(false);
      await expectAccessible(page);
      await page.screenshot({
        path: `${evidence}/test-${line}-${width}.png`,
        fullPage: true,
      });
      await page.getByRole("button", { name: "Devam et" }).click();
      await expect(
        page.getByText(/data-site-key="cael_pk_[0-9a-f]{32}"/),
      ).toBeVisible();
      await page.getByRole("tab", { name: "Shopify" }).click();
      await expect(page.getByText(/theme\.liquid/)).toBeVisible();
      expect(await overflows(page)).toBe(false);
      await expectAccessible(page);
      await page.screenshot({
        path: `${evidence}/install-${line}-${width}.png`,
        fullPage: true,
      });

      const { data: setup } = await localDatabase()
        .from("assistant_setups")
        .select(
          "line, platform, conversation_starters, sites(widget_accent_color, widget_position)",
        )
        .eq("organization_id", tenantBId)
        .single();
      expect(setup).toMatchObject({
        line,
        platform: line === "ecommerce" ? "ikas" : "hotelrunner",
        sites: {
          widget_accent_color: "#0f766e",
          widget_position: "bottom-left",
        },
      });
      expect(setup?.conversation_starters[0]).toBe("Kargo ne zaman gelir?");

      await page.getByRole("button", { name: "Tamam, sitemde" }).click();
      await expect(page).toHaveURL(/\/app$/);
      await expect(
        page.getByRole("heading", { name: "İlk temsilcinizi kuralım" }),
      ).toHaveCount(0);

      // The agent overview lists what is still open, from real records.
      await page.goto("/app/assistant");
      await expect(
        page.getByRole("heading", { level: 1, name: /Asistanı$/ }),
      ).toBeVisible();
      const todos = page.getByRole("region", { name: /Yapılacaklar/ });
      await expect(
        todos.getByRole("heading", { name: "Bilgi kaynağını onaylayın" }),
      ).toBeVisible();
      await expect(
        todos.getByRole("heading", { name: "Alan adınızı doğrulayın" }),
      ).toBeVisible();
      // Installed through the wizard, so that step is no longer listed.
      await expect(
        todos.getByRole("heading", { name: "Sitenize ekleyin" }),
      ).toHaveCount(0);
      await expect(
        page
          .getByRole("region", { name: /Son 7 günde/ })
          .getByText("Temsilciye devredildi"),
      ).toBeVisible();
      expect(await overflows(page)).toBe(false);
      await expectAccessible(page);
      await page.screenshot({
        path: `${evidence}/assistant-${line}-${width}.png`,
        fullPage: true,
      });
    });
});
