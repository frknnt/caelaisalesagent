import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";

import type { Page } from "@playwright/test";

import { expect, expectAccessible, localDatabase, test } from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

const ownerAUserId = "a1111111-1111-4111-8111-111111111111";
const evidenceDir = "docs/evidence/P3.5/screenshots";

async function expectNoOverflow(page: Page) {
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    ),
  ).toBe(false);
}

test("an empty workspace sets up, publishes and installs through the wizard alone", async ({
  page,
  context,
}) => {
  test.setTimeout(180_000);
  const database = localDatabase();
  const organizationId = randomUUID();
  const suffix = organizationId.slice(0, 8);
  expect(
    (
      await database.from("organizations").insert({
        id: organizationId,
        name: "Sihirbaz E2E Internal",
        public_name: "Sihirbaz E2E",
        slug: `sihirbaz-e2e-${suffix}`,
      })
    ).error,
  ).toBeNull();
  expect(
    (
      await database.from("memberships").insert({
        organization_id: organizationId,
        user_id: ownerAUserId,
        role: "owner",
      })
    ).error,
  ).toBeNull();
  try {
    await context.addCookies([
      {
        name: "cael-active-organization",
        value: organizationId,
        url: test.info().project.use.baseURL ?? "",
      },
    ]);
    await mkdir(evidenceDir, { recursive: true });

    // The old checklist address lands in the wizard: one setup path.
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/app/onboarding");
    await expect(page).toHaveURL(/\/app\/setup$/);
    await expect(
      page.getByRole("heading", { name: "İlk temsilcinizi oluşturalım" }),
    ).toBeVisible();
    await expectAccessible(page);
    await expectNoOverflow(page);

    await page.getByLabel("İşletme adı").fill("P35 Sihirbaz");
    await page.getByLabel("Web sitenizin adresi").fill("www.p35-sihirbaz.test");
    await page.getByRole("button", { name: "Temsilcimi oluştur" }).click();
    await expect(
      page.getByRole("heading", { name: "Temsilcinizle tanışın" }),
    ).toBeVisible();
    const siteId = new URL(page.url()).searchParams.get("site") ?? "";
    expect(siteId).toMatch(/^[0-9a-f-]{36}$/);

    // Optional sector pack: agent settings, form and result in one step.
    const packs = page.getByRole("region", { name: /Hazır paketle başla/ });
    await packs.getByRole("button", { name: /B2B yazılım/ }).click();
    await expect(
      packs.getByRole("button", { name: /B2B yazılım · uygulandı/ }),
    ).toHaveAttribute("aria-pressed", "true");
    const { count: publishedForms } = await database
      .from("conversion_schemas")
      .select("id", { count: "exact", head: true })
      .eq("site_id", siteId)
      .not("published_version_id", "is", null);
    expect(publishedForms).toBe(1);
    await expectAccessible(page);
    await expectNoOverflow(page);

    await page.getByRole("button", { name: "Kaydet ve devam et" }).click();
    await page
      .getByRole("button", { name: "İyi görünüyor, deneyelim" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Temsilciniz hazır, deneyin" }),
    ).toBeVisible();
    await page
      .getByLabel("Deneme mesajı")
      .fill("Hangi hizmetleri sunuyorsunuz?");
    await page.getByRole("button", { name: "Gönder" }).click();
    await expect(
      page.getByRole("list", { name: "Deneme sohbeti" }),
    ).toContainText("önizleme yanıtıdır");

    // Explicit publish step with a summary computed from real state.
    await page.getByRole("button", { name: "Devam et" }).click();
    await expect(
      page.getByRole("heading", { name: "Temsilcinizi yayınlayın" }),
    ).toBeVisible();
    const summary = page.getByRole("list", { name: "Yayın öncesi özet" });
    await expect(summary).toContainText("Onaylı bilgi kaynağı yok");
    await expect(summary).toContainText("Kurulum kodu hazır");
    await expectAccessible(page);
    await expectNoOverflow(page);
    await page.getByRole("button", { name: "Yayınla" }).click();

    await expect(
      page.getByRole("heading", { name: "Temsilcinizi sitenize ekleyin" }),
    ).toBeVisible();
    await expect(page.getByText("Kurulum bekleniyor.")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Tamam, sitemde" }),
    ).toHaveCount(0);
    const { data: agent } = await database
      .from("agents")
      .select("published_version_id, draft_version_id")
      .eq("site_id", siteId)
      .single();
    expect(agent?.published_version_id).toBeTruthy();
    expect(agent?.draft_version_id).toBeNull();
    const { data: waiting } = await database
      .from("assistant_setups")
      .select("status")
      .eq("site_id", siteId)
      .single();
    expect(waiting?.status).toBe("draft");
    await page.setViewportSize({ width: 1440, height: 1000 });
    await expectAccessible(page);
    await expectNoOverflow(page);
    await page.screenshot({
      path: `${evidenceDir}/wizard-waiting-install-1440.png`,
      fullPage: true,
    });

    // The widget loading on the site is what marks it installed.
    const { data: key } = await database
      .from("site_keys")
      .select("id")
      .eq("site_id", siteId)
      .limit(1)
      .single();
    // The same server-side call the widget makes when it opens on an allowed
    // host of the site: it checks the key and the domain, then records it.
    const { data: opened, error: openError } = await database.rpc(
      "create_widget_session",
      {
        p_site_key_id: key?.id ?? "",
        p_hostname: "www.p35-sihirbaz.test",
        p_origin: "https://www.p35-sihirbaz.test",
        p_bootstrap_id: randomUUID(),
        p_client_hash: null as unknown as string,
        p_ttl_seconds: 600,
      },
    );
    expect(openError).toBeNull();
    expect(opened?.[0]?.outcome).toBe("allowed");
    await page.getByRole("button", { name: "Şimdi kontrol et" }).click();
    await expect(page.getByText(/Kuruldu: temsilciniz/)).toBeVisible();
    await page.screenshot({
      path: `${evidenceDir}/wizard-installed-1440.png`,
      fullPage: true,
    });
  } finally {
    await context.clearCookies({ name: "cael-active-organization" });
    expect(
      (
        await database
          .from("memberships")
          .delete()
          .eq("organization_id", organizationId)
          .eq("user_id", ownerAUserId)
      ).error,
    ).toBeNull();
  }
});
