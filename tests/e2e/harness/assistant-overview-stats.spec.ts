import { mkdir } from "node:fs/promises";

import {
  expect,
  expectAccessible,
  localDatabase,
  signIn,
  test,
} from "../support";

const siteA = "a0000000-0000-4000-8000-000000000101";
const evidence = "docs/evidence/assistant-overview-stats";

async function login(page: import("@playwright/test").Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await signIn(page, email);
  await page.waitForURL(/\/app/);
}

async function stopped() {
  const { data, error } = await localDatabase()
    .from("agents")
    .select("emergency_stop")
    .eq("site_id", siteA)
    .single();
  expect(error).toBeNull();
  return data!.emergency_stop;
}

const overflows = (page: import("@playwright/test").Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );

test.describe("overview and analytics counters", () => {
  test.beforeAll(async () => {
    await mkdir(evidence, { recursive: true });
    // The seed has no agent for tenant A's site; pausing needs one.
    const database = localDatabase();
    const { data: site } = await database
      .from("sites")
      .select("organization_id")
      .eq("id", siteA)
      .single();
    const { error } = await database
      .from("agents")
      .upsert(
        { organization_id: site!.organization_id, site_id: siteA },
        { onConflict: "organization_id,site_id", ignoreDuplicates: true },
      );
    expect(error).toBeNull();
  });
  test.afterAll(async () => {
    await localDatabase()
      .from("agents")
      .update({ emergency_stop: false })
      .eq("site_id", siteA);
  });

  test("an owner pauses and resumes the agent from the publish page", async ({
    page,
  }) => {
    await login(page, "owner-a@example.test");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/app/deploy?site=${siteA}`);
    expect(await stopped()).toBe(false);
    await expect(page.getByText("Çalışıyor", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Temsilciyi durdur" }).click();
    await expect(
      page.getByRole("button", { name: "Temsilciyi yeniden başlat" }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/app\/deploy\?site=/);
    expect(await stopped()).toBe(true);

    await page
      .getByRole("button", { name: "Temsilciyi yeniden başlat" })
      .focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("button", { name: "Temsilciyi durdur" }),
    ).toBeVisible();
    expect(await stopped()).toBe(false);
    await page.screenshot({ path: `${evidence}/deploy-1440.png` });
    await expectAccessible(page);
  });

  test("analytics shows conversation counters; a viewer gets no connector count", async ({
    page,
  }) => {
    await login(page, "owner-a@example.test");
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/app/analytics");
    const panel = page.getByRole("region", { name: "Sohbet istatistikleri" });
    await expect(panel).toBeVisible();
    for (const label of [
      "Sohbet",
      "Mesaj",
      "Olumlu değerlendirme",
      "Olumsuz değerlendirme",
      "Potansiyel müşteri",
      "İnsan desteği istendi",
      "Bağlayıcı çağrısı",
    ])
      await expect(panel.getByText(label, { exact: true })).toBeVisible();
    expect(await overflows(page)).toBe(false);
    await page.screenshot({
      path: `${evidence}/analytics-375.png`,
      fullPage: true,
    });
    await expectAccessible(page);

    await login(page, "member-a@example.test");
    await page.goto("/app/analytics");
    await expect(
      page.getByText("Bu sayıyı görme yetkiniz yok veya şu an alınamadı."),
    ).toHaveCount(1);
    await page.goto(`/app/deploy?site=${siteA}`);
    await expect(
      page.getByRole("button", { name: "Temsilciyi durdur" }),
    ).toHaveCount(0);
  });
});
