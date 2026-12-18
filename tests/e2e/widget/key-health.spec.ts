import type { Page } from "@playwright/test";

import { localDatabase, signIn } from "../support";
import {
  appUrl,
  createKeyA,
  expect,
  expectNoWidget,
  hostPage,
  openWidget,
  revokeKey,
  siteA,
  test,
} from "./widget-support";

// F07: a refused widget is visible to the site owner, and a new key fixes it.
// The counts are shared with the rest of the suite, so each test starts and
// ends without any for site A.
async function clearDenials() {
  const { error } = await localDatabase()
    .from("widget_denial_counts")
    .delete()
    .eq("site_id", siteA);
  if (error) throw error;
}

async function signInAs(page: Page, email: string) {
  await page.goto(`${appUrl}/login`);
  await signIn(page, email);
  await expect(page).toHaveURL(/\/app(\?|$)/);
}

const alertFor = (page: Page) =>
  page.getByRole("alert", { name: /widget durumu/ });

// The worker fixture adds the verified test hosts; without it a lone run of
// this file has no shop-a.localhost and every key is refused by host policy.
test.beforeEach(async ({ keys }) => {
  expect(keys.a).toBeTruthy();
  await clearDenials();
});
test.afterEach(clearDenials);

for (const viewport of [
  { width: 375, height: 812 },
  { width: 1440, height: 900 },
]) {
  test(`a revoked key turns into a red alert and a new key opens the widget (${viewport.width}px)`, async ({
    page,
    browser,
  }) => {
    const { id, key } = await createKeyA();
    await revokeKey(id);
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));

    // The visitor sees nothing broken: no widget, no script error.
    await page.goto(hostPage("shop-a", { key }));
    await expectNoWidget(page);
    expect(errors).toEqual([]);

    const owner = await browser.newPage({ viewport });
    try {
      await signInAs(owner, "owner-a@example.test");
      // The agent list stays clean; the alert lives on Test ve yayın.
      await expect(alertFor(owner)).toHaveCount(0);
      await owner.goto(`${appUrl}/app/deploy?site=${siteA}`);
      await expect(alertFor(owner)).toContainText(
        "iptal edilmiş veya süresi dolmuş anahtar",
      );
      await expect(alertFor(owner)).toContainText("iptal edilmiş anahtar: 1");
      await owner.screenshot({
        path: test.info().outputPath(`deploy-${viewport.width}.png`),
      });
      await owner
        .getByRole("button", { name: "Yeni canlı anahtar oluştur" })
        .click();
      await expect(
        owner.getByText("Yeni canlı anahtar oluşturuldu"),
      ).toBeVisible();
      // Fixed until a visitor's page loads the old key again.
      await expect(alertFor(owner)).toHaveCount(0);
      const { data, error } = await localDatabase()
        .from("site_keys")
        .select("id, public_key")
        .eq("site_id", siteA)
        .eq("environment", "production")
        .is("revoked_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .single();
      if (error) throw error;
      try {
        await expect(owner.getByText(data.public_key).first()).toBeAttached();
        await page.goto(hostPage("shop-a", { key: data.public_key }));
        await page.setViewportSize(viewport);
        await openWidget(page);
        await page.screenshot({
          path: test.info().outputPath(`open-${viewport.width}.png`),
        });
      } finally {
        await revokeKey(data.id);
      }
      await expect(owner.locator("body")).not.toContainText(key);
    } finally {
      await owner.close();
    }
  });
}

test("a foreign host is refused, counted and never shown to an editor", async ({
  page,
  browser,
  keys,
}) => {
  await page.goto(hostPage("shop-b", { key: keys.a }));
  await expectNoWidget(page);

  const admin = await browser.newPage();
  try {
    await signInAs(admin, "admin-a@example.test");
    await admin.goto(`${appUrl}/app/deploy?site=${siteA}`);
    const notice = admin.getByRole("status", { name: /widget durumu/ });
    await expect(notice).toContainText("izin verilmeyen alan adı: 1");
    // A foreign host alone does not break the widget where it is allowed.
    await expect(alertFor(admin)).toHaveCount(0);
  } finally {
    await admin.close();
  }

  const editor = await browser.newPage();
  try {
    await signInAs(editor, "editor-a@example.test");
    await editor.goto(`${appUrl}/app/deploy?site=${siteA}`);
    await expect(
      editor.getByRole("heading", { name: "Test ve yayın" }),
    ).toBeVisible();
    await expect(editor.getByLabel(/widget durumu/)).toHaveCount(0);
    await expect(
      editor.getByRole("button", { name: "Yeni canlı anahtar oluştur" }),
    ).toHaveCount(0);
  } finally {
    await editor.close();
  }
});
