import type { Page } from "@playwright/test";

import { hostUrl } from "../../../scripts/e2e-environment.mjs";
import { localDatabase, signIn } from "../support";
import {
  appUrl,
  expect,
  expectNoWidget,
  frame,
  hostPage,
  openWidget,
  signedIn,
  siteA,
  test,
  visitorAddress,
} from "./widget-support";

// Parity: security filters set in the panel are applied by the widget server.
// Each test starts and ends with no filters and no filter counts for site A.
const filterReasons = ["ip_blocked", "country_blocked", "spam", "off_topic"];

async function resetFilters() {
  const owner = await signedIn("owner-a@example.test");
  const { error } = await owner.from("site_security_filters").upsert(
    {
      site_id: siteA,
      organization_id: "a0000000-0000-4000-8000-000000000001",
      blocked_ips: [],
      blocked_countries: [],
      blocked_topics: [],
      spam_filter_enabled: false,
    },
    { onConflict: "site_id" },
  );
  if (error) throw error;
  const counts = await localDatabase()
    .from("widget_denial_counts")
    .delete()
    .eq("site_id", siteA)
    .in("reason", filterReasons);
  if (counts.error) throw counts.error;
}

test.beforeEach(async ({ keys }) => {
  expect(keys.a).toBeTruthy();
  await resetFilters();
});
test.afterEach(resetFilters);

async function openSettings(page: Page) {
  await page.goto(`${appUrl}/login`);
  await signIn(page, "owner-a@example.test");
  await expect(page).toHaveURL(/\/app(\?|$)/);
  await page.goto(`${appUrl}/app/security?site=${siteA}`);
  await expect(
    page.getByRole("heading", { name: "Güvenlik filtreleri" }),
  ).toBeVisible();
}

for (const viewport of [
  { width: 375, height: 812 },
  { width: 1440, height: 900 },
]) {
  test(`filters saved in the panel stop a blocked visitor and an off-topic message (${viewport.width}px)`, async ({
    browser,
    page,
    request,
    keys,
  }) => {
    test.setTimeout(60_000);
    await page.setViewportSize(viewport);
    const blocked = visitorAddress();
    const owner = await browser.newPage({ viewport });
    try {
      await openSettings(owner);
      // Empty state: nothing filtered yet.
      await expect(
        owner.getByText("Son 24 saatte filtreye takılan istek yok."),
      ).toBeVisible();

      // Error state: a malformed address is refused and nothing is saved.
      await owner.getByLabel("Engellenen IP adresleri").fill("203.0.113.300");
      await owner.getByRole("button", { name: "Filtreleri kaydet" }).click();
      await expect(
        owner.getByRole("alert").filter({ hasText: "IP listesinde geçersiz" }),
      ).toBeVisible();

      await owner
        .getByLabel("Engellenen IP adresleri")
        .fill(`${blocked}\n203.0.113.0/24`);
      await owner
        .getByLabel("Engellenen konular ve kelimeler")
        .fill("bahis\nkripto para");
      await owner.getByRole("button", { name: "Filtreleri kaydet" }).click();
      await expect(
        owner
          .getByRole("status")
          .filter({ hasText: "Güvenlik filtreleri kaydedildi" }),
      ).toBeVisible();
      await expect(owner.getByLabel("Engellenen IP adresleri")).toHaveValue(
        `${blocked}\n203.0.113.0/24`,
      );
      await owner.screenshot({
        path: test.info().outputPath(`security-${viewport.width}.png`),
        fullPage: true,
      });

      // A visitor from the blocked address never gets a widget: the server
      // answers the bootstrap with the same 403 as any refusal. A browser
      // cannot read that status across origins, so it is read outside one.
      const refused = await request.post(`${appUrl}/api/widget/v1/bootstrap`, {
        headers: { "x-real-ip": blocked, origin: hostUrl("shop-a") },
        data: JSON.stringify({ key: keys.a }),
      });
      expect(refused.status()).toBe(403);
      await page.setExtraHTTPHeaders({ "x-real-ip": blocked });
      await page.goto(hostPage("shop-a", { key: keys.a }));
      await expectNoWidget(page);

      // Another visitor asks an off-topic question: a fixed, polite answer,
      // the handoff link stays, and nothing reaches the model or the database.
      await page.setExtraHTTPHeaders({ "x-real-ip": visitorAddress() });
      await page.goto(hostPage("shop-a", { key: keys.a }));
      await openWidget(page);
      const question = `BAHİS oynatıyor musunuz ${Date.now()}`;
      await frame(page)
        .getByRole("textbox", { name: "Mesajınız" })
        .fill(question);
      await frame(page).getByRole("button", { name: "Gönder" }).click();
      await expect(
        frame(page).getByText("Bu konuda yardımcı olamıyorum"),
      ).toBeVisible();
      await expect(
        frame(page).getByRole("link", { name: "Bir kişiyle görüş" }),
      ).toBeVisible();
      const stored = await localDatabase()
        .from("messages")
        .select("id", { count: "exact", head: true })
        .eq("body", question);
      expect(stored.error).toBeNull();
      expect(stored.count).toBe(0);

      // The owner sees counts only, by reason.
      await owner.reload();
      const hits = owner.getByRole("region", { name: "Son 24 saat" });
      await expect(hits).toContainText("Engelli IP");
      await expect(hits).toContainText("Konu dışı");
      await expect(hits).not.toContainText(blocked);
    } finally {
      await owner.close();
    }
  });
}
