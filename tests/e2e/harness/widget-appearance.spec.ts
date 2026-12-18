import { mkdir } from "node:fs/promises";

import {
  expect,
  expectAccessible,
  localDatabase,
  signIn,
  test,
} from "../support";

const siteA = "a0000000-0000-4000-8000-000000000101";
const evidence = "docs/evidence/widget-appearance";

async function resetLook() {
  const { error } = await localDatabase()
    .from("sites")
    .update({
      widget_accent_color: "#0b0c0f",
      widget_position: "bottom-right",
      widget_subtitle: null,
      widget_starters: [],
      widget_launcher_label: null,
      widget_offset_x: 0,
      widget_offset_y: 0,
    })
    .eq("id", siteA);
  expect(error).toBeNull();
}

const overflows = (page: import("@playwright/test").Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );

test.describe.serial("widget appearance page", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test.beforeAll(async () => {
    const { data } = await localDatabase()
      .from("sites")
      .select("widget_accent_color")
      .eq("id", siteA)
      .single();
    expect(data).not.toBeNull();
  });
  test.afterAll(resetLook);

  for (const width of [375, 1440])
    test(`an owner saves the look at ${width}px`, async ({ page }) => {
      await resetLook();
      await page.setViewportSize({ width, height: width === 375 ? 812 : 960 });
      await page.goto("/login");
      await signIn(page, "owner-a@example.test");
      await expect(page).toHaveURL(/\/app$/);
      await page.goto(`/app/appearance?site=${siteA}`);
      await expect(
        page.getByRole("heading", { level: 1, name: "Widget görünümü" }),
      ).toBeVisible();
      expect(await overflows(page)).toBe(false);
      await expectAccessible(page);

      await page.getByLabel("Alt başlık").fill("Genelde hemen yanıtlar");
      await page
        .getByLabel("Başlatıcı 1 düğme etiketi", { exact: true })
        .fill("Kargo ne zaman gelir?");
      await expect(
        page.getByLabel("Başlatıcı 1 gönderilen mesaj", { exact: true }),
      ).toHaveValue("Kargo ne zaman gelir?");
      await page.getByLabel("Sohbet düğmesi yazısı").fill("Sorunuz mu var?");
      await page.getByLabel("Sol alt").check();
      await page.getByLabel("Yandan ek boşluk (px)").fill("24");
      await page.getByLabel("Renk #7c3aed").check({ force: true });
      const preview = page.getByRole("figure", { name: "Widget önizlemesi" });
      await expect(preview).toContainText("Genelde hemen yanıtlar");
      await expect(preview).toContainText("Kargo ne zaman gelir?");
      await expect(
        page.getByText("Sohbet düğmesi: soldan 40 px, alttan 16 px."),
      ).toBeVisible();
      await mkdir(evidence, { recursive: true });
      await page.screenshot({
        path: `${evidence}/panel-${width}.png`,
        fullPage: true,
      });

      // Keyboard: the save button is reached and pressed without a mouse.
      await page.getByRole("button", { name: "Görünümü kaydet" }).focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("status").filter({ hasText: "kaydedildi" }),
      ).toBeVisible();

      const { data } = await localDatabase()
        .from("sites")
        .select(
          "widget_accent_color, widget_position, widget_subtitle, widget_starters, widget_launcher_label, widget_offset_x, widget_offset_y",
        )
        .eq("id", siteA)
        .single();
      expect(data).toEqual({
        widget_accent_color: "#7c3aed",
        widget_position: "bottom-left",
        widget_subtitle: "Genelde hemen yanıtlar",
        widget_starters: ["Kargo ne zaman gelir?"],
        widget_launcher_label: "Sorunuz mu var?",
        widget_offset_x: 24,
        widget_offset_y: 0,
      });

      // An offset the widget cannot use is stopped by the field itself
      // (max 240); the server refuses it too (unit and pgTAP tests).
      const bottom = page.getByLabel("Alttan ek boşluk (px)");
      await bottom.fill("999");
      await page.getByRole("button", { name: "Görünümü kaydet" }).click();
      expect(
        await bottom.evaluate(
          (input: HTMLInputElement) => input.validity.valid,
        ),
      ).toBe(false);
      const { data: after } = await localDatabase()
        .from("sites")
        .select("widget_offset_y")
        .eq("id", siteA)
        .single();
      expect(after?.widget_offset_y).toBe(0);
      await expectAccessible(page);
    });

  test("a viewer sees the look but cannot change it", async ({ page }) => {
    await page.goto("/login");
    await signIn(page, "member-a@example.test");
    await expect(page).toHaveURL(/\/app$/);
    await page.goto(`/app/appearance?site=${siteA}`);
    await expect(page.getByLabel("Alt başlık")).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Görünümü kaydet" }),
    ).toHaveCount(0);
    await expectAccessible(page);
  });
});
