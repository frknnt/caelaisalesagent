import { mkdir } from "node:fs/promises";

import type { FrameLocator, Page } from "@playwright/test";

import { hostUrl, serverUrl } from "../../../scripts/e2e-environment.mjs";
import { expectAccessible, localDatabase } from "../support";
import {
  expect,
  frame as widgetFrame,
  hostPage,
  openWidget,
  test,
} from "../widget/widget-support";

test.use({ storageState: "tmp/e2e/owner-a.json" });
test.describe.configure({ mode: "serial" });

let schemaId = "";
const schemaName = `P2.2 renderer proof ${crypto.randomUUID()}`;

async function completeForm(
  root: Page | FrameLocator,
  invalidFirst = false,
  expectCompleteScreen = true,
) {
  await expect(root.getByRole("button", { name: "Continue" })).toBeEnabled();
  await root.getByLabel("Ad soyad *").fill("Ada Lovelace");
  await root
    .getByLabel("İş e-postası *")
    .fill(invalidFirst ? "not-an-email" : "ada@example.test");
  await root.getByRole("button", { name: "Continue" }).click();
  await root.getByLabel("Neyle ilgileniyorsunuz? *").selectOption("pricing");
  await root
    .getByLabel(/İlgili ürün güncellemelerini almayı kabul ediyorum/)
    .check();
  await root.getByRole("button", { name: "Review" }).click();
  if (invalidFirst) {
    // The server validates the value before it can be confirmed (P2.3).
    await root.getByRole("button", { name: "Confirm İş e-postası" }).click();
    await expect(root.locator("#conversion-work_email-error")).toHaveText(
      "Geçersiz e-posta adresi.",
    );
    await root.getByRole("button", { name: "Edit İş e-postası" }).click();
    await root.getByLabel("İş e-postası *").fill("ada@example.test");
    await root.getByRole("button", { name: "Continue" }).click();
    await root.getByRole("button", { name: "Review" }).click();
  }
  // P2.3: a critical value reaches the submission only once confirmed.
  await expect(root.getByRole("button", { name: "Submit" })).toBeDisabled();
  await root.getByRole("button", { name: "Confirm İş e-postası" }).click();
  await expect(root.getByText("Confirmed", { exact: true })).toBeVisible();
  await root.getByRole("button", { name: "Submit" }).click();
  if (expectCompleteScreen)
    await expect(root.getByRole("heading", { name: "Complete" })).toBeVisible();
}

test("publishes one schema for all P2.2 surfaces", async ({ page }) => {
  // A new schema on the shop-a widget's site. Without these parameters the
  // page opens the first site by name (other files add sites to tenant A) and
  // edits the latest schema there, which another file may have changed.
  await page.goto(
    "/app/conversions?site=a0000000-0000-4000-8000-000000000101&new=1",
  );
  await page.getByLabel("Form adı").fill(schemaName);
  await page.getByLabel("Form başlığı").fill("Talk to the Cael team");
  await page.getByRole("button", { name: "Yeni taslağı kaydet" }).click();
  // Until the save lands, the release controls still belong to the schema an
  // earlier file left on this page; publishing then would miss this schema.
  await expect(
    page.getByText("Taslak kaydedildi. Yayındaki formlar değişmedi."),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /Taslak v\d+ sürümünü yayınla/ })
    .click();
  await expect(
    page.getByText("Taslak yeni oturumlar için yayınlandı."),
  ).toBeVisible();
  const { data } = await localDatabase()
    .from("conversion_schemas")
    .select("id")
    .eq("name", schemaName)
    .single();
  schemaId = data?.id ?? "";
  expect(schemaId).not.toBe("");
});

test("standalone is responsive, accessible and uses server validation", async ({
  page,
}) => {
  await mkdir("docs/evidence/P2.2/screenshots", { recursive: true });
  for (const { width, height } of [
    { width: 375, height: 900 },
    { width: 1440, height: 900 },
    { width: 667, height: 375 },
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(
      `${serverUrl("standard")}/forms/${schemaId}?surface=standalone&accent=%236657e2&radius=24`,
    );
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await expect(page.locator("body > header")).toBeHidden();
    await expect(page.locator("body > footer")).toBeHidden();
    await expectAccessible(page);
    if (height === 900)
      await page.screenshot({
        path: `docs/evidence/P2.2/screenshots/standalone-${width}.png`,
        fullPage: true,
      });
    if (width === 375) await completeForm(page, true);
  }
});

test("inline iframe isolates host theme and completes as inline", async ({
  page,
}) => {
  await page.goto(
    hostPage("shop-a", {
      app: serverUrl("standard"),
      conversion: schemaId,
      "conversion-surface": "inline",
      css: "theme",
    }),
  );
  const form = page.frameLocator('iframe[title="Secure form"]');
  await expect(
    form.getByRole("heading", { name: "Talk to the Cael team" }),
  ).toBeVisible();
  expect(
    await form
      .getByRole("heading", { name: "Talk to the Cael team" })
      .evaluate((element) => getComputedStyle(element).color),
  ).not.toBe("rgb(255, 0, 0)");
  await completeForm(form);
});

test("modal traps focus, closes with Escape and completes as modal", async ({
  page,
}) => {
  await page.goto(
    hostPage("shop-a", {
      app: serverUrl("standard"),
      conversion: schemaId,
      "conversion-surface": "modal",
    }),
  );
  const trigger = page.getByRole("button", { name: "Open contact form" });
  await trigger.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("button", { name: "Close form" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await completeForm(
    page.frameLocator('iframe[title="Secure form"]'),
    false,
    false,
  );
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("chat form card uses the shared renderer and analytics distinguishes all surfaces", async ({
  page,
  keys,
}) => {
  await page.goto(
    `${hostUrl("shop-a")}/?${new URLSearchParams({ key: keys.a, app: serverUrl("standard") })}`,
  );
  await openWidget(page);
  const chat = widgetFrame(page);
  await chat.getByRole("button", { name: schemaName }).click();
  await completeForm(chat.frameLocator("#conversion-frame"));

  const { data: events } = await localDatabase()
    .from("conversion_completion_events")
    .select("surface")
    .eq("schema_id", schemaId);
  expect(
    [...new Set(events?.map(({ surface }) => surface) ?? [])].sort(),
  ).toEqual(["chat", "inline", "modal", "standalone"]);
});
