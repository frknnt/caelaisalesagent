import { mkdir } from "node:fs/promises";

import {
  expect,
  expectAccessible,
  localDatabase,
  signIn,
  test,
} from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

const managerSchemaName = `P2.1 lead flow ${crypto.randomUUID()}`;
const editorSchemaName = `Editor conversion proof ${crypto.randomUUID()}`;

test("manager builds, previews, publishes and rolls back a multi-step schema", async ({
  page,
}) => {
  await page.goto("/app/conversions");
  await expect(
    page.getByRole("heading", { name: "Dönüşüm formları" }),
  ).toBeVisible();
  const newSchema = page.getByRole("link", { name: "Yeni form" });
  if ((await newSchema.count()) > 0) await newSchema.click();
  await expect(page.getByText("Henüz sürüm yok.")).toBeVisible();
  await page.getByLabel("Form adı").fill(managerSchemaName);
  await page.getByLabel("Form başlığı").fill("Book a consultation");
  await page.getByRole("button", { name: "+ telefon" }).click();
  await page.getByLabel("Etiket").last().fill("Phone number");
  await page.getByRole("button", { name: "Formu önizle" }).click();
  await expect(
    page.getByRole("region", { name: "Form önizlemesi" }),
  ).toContainText("Book a consultation");
  await page.getByRole("button", { name: "Yeni taslağı kaydet" }).click();
  await expect(
    page.getByText("Taslak kaydedildi. Yayındaki formlar değişmedi."),
  ).toBeVisible();

  const database = localDatabase();
  let { data: aggregate } = await database
    .from("conversion_schemas")
    .select("*")
    .eq("name", managerSchemaName)
    .single();
  expect(aggregate?.published_version_id).toBeNull();
  await page
    .getByRole("button", { name: "Taslak v1 sürümünü yayınla" })
    .click();
  await expect(
    page.getByText("Taslak yeni oturumlar için yayınlandı."),
  ).toBeVisible();
  ({ data: aggregate } = await database
    .from("conversion_schemas")
    .select("*")
    .eq("name", managerSchemaName)
    .single());
  const versionOne = aggregate?.published_version_id;
  expect(versionOne).toBeTruthy();

  await page.getByLabel("Form başlığı").fill("Book a guided consultation");
  await page.getByRole("button", { name: "Yeni taslağı kaydet" }).click();
  ({ data: aggregate } = await database
    .from("conversion_schemas")
    .select("*")
    .eq("name", managerSchemaName)
    .single());
  expect(aggregate?.published_version_id).toBe(versionOne);
  await page
    .getByRole("button", { name: "Taslak v2 sürümünü yayınla" })
    .click();
  await page.getByRole("button", { name: "v1 sürümüne dön" }).click();
  await expect(
    page.getByText(/Açık oturumlar başladıkları sürümü kullanmaya devam eder/),
  ).toBeVisible();
  ({ data: aggregate } = await database
    .from("conversion_schemas")
    .select("*")
    .eq("name", managerSchemaName)
    .single());
  expect(aggregate?.published_version_id).toBe(versionOne);

  await page.getByLabel("Form adı").focus();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Form başlığı")).toBeFocused();
  await page.goto(
    `/app/conversions?site=${aggregate?.site_id}&schema=${aggregate?.id}&error=SAVE_FAILED`,
  );
  await expect(page.locator('p[role="alert"]')).toContainText(
    "Yeniden denemeden önce sayfayı yenileyin",
  );
  await mkdir("docs/evidence/P2.1/screenshots", { recursive: true });
  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.reload();
    const layout = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      widest: [...document.querySelectorAll<HTMLElement>("body *")]
        .map((element) => ({
          element: `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ""}`,
          right: Math.round(element.getBoundingClientRect().right),
          scrollWidth: element.scrollWidth,
        }))
        .sort(
          (left, right) =>
            Math.max(right.right, right.scrollWidth) -
            Math.max(left.right, left.scrollWidth),
        )
        .slice(0, 5),
    }));
    expect(layout.scrollWidth, JSON.stringify(layout)).toBeLessThanOrEqual(
      layout.clientWidth,
    );
    await expectAccessible(page);
    await page.screenshot({
      path: `docs/evidence/P2.1/screenshots/conversion-editor-${width}.png`,
      fullPage: true,
    });
  }
});

test("editor can save while viewer remains read-only", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/login");
  await signIn(page, "editor-a@example.test");
  await expect(page).toHaveURL(/\/app(?:[/?#]|$)/);
  await page.goto("/app/conversions");
  await page.getByRole("link", { name: "Yeni form" }).click();
  await page.getByLabel("Form adı").fill(editorSchemaName);
  await page.getByRole("button", { name: "Yeni taslağı kaydet" }).click();
  await expect(
    page.getByText("Taslak kaydedildi. Yayındaki formlar değişmedi."),
  ).toBeVisible();

  await page.context().clearCookies();
  await page.goto("/login");
  await signIn(page, "member-a@example.test");
  await expect(page).toHaveURL(/\/app(?:[/?#]|$)/);
  await page.goto("/app/conversions");
  await expect(
    page.getByText("Görüntüleyici erişimi salt okunurdur."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Yeni taslağı kaydet" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /sürümünü yayınla|sürümüne dön/ }),
  ).toHaveCount(0);
  await expectAccessible(page);
});
