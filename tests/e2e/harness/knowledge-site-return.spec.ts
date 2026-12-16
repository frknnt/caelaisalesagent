import { expect, localDatabase, test, tenantAId } from "../support";

/**
 * Audit F04: a training form keeps the site it was sent from. Tenant A gets a
 * second site whose name sorts first, so "Tenant A Main" is not the default.
 */
test.use({ storageState: "tmp/e2e/owner-a.json" });

const firstSiteId = "a0000000-0000-4000-8000-0000000f0401";
const mainSiteId = "a0000000-0000-4000-8000-000000000101";
const tenantBSiteId = "b0000000-0000-4000-8000-000000000101";

test.beforeEach(async () => {
  const db = localDatabase();
  const { error } = await db.from("sites").upsert({
    id: firstSiteId,
    organization_id: tenantAId,
    name: "AAA F04 ilk site",
    public_name: "AAA F04 ilk site",
    widget_title: "F04",
  });
  expect(error).toBeNull();
  await db
    .from("knowledge_sources")
    .delete()
    .in("site_id", [firstSiteId, mainSiteId, tenantBSiteId]);
});

// The extra site goes again: other specs open tenant A's first site.
test.afterAll(async () => {
  const db = localDatabase();
  await db
    .from("knowledge_sources")
    .delete()
    .in("site_id", [firstSiteId, mainSiteId]);
  const { error } = await db.from("sites").delete().eq("id", firstSiteId);
  expect(error).toBeNull();
});

const openForm = async (
  page: import("@playwright/test").Page,
  tab: string,
  title: string,
) => {
  await page.goto(`/app/knowledge?site=${mainSiteId}&tab=${tab}`);
  await page
    .locator("details:not([open]) summary")
    .filter({ hasText: "Yeni eğitim ekle" })
    .click();
  const form = page.locator("form").filter({ hasText: title });
  await expect(form.locator('select[name="siteId"]')).toHaveValue(mainSiteId);
  return form;
};

const expectStayedOnMain = async (
  page: import("@playwright/test").Page,
  tab: string,
  row: string,
) => {
  await expect(page.getByRole("status")).toContainText(
    "eğitim kuyruğuna alındı",
  );
  const url = new URL(page.url());
  expect(url.searchParams.get("site")).toBe(mainSiteId);
  expect(url.searchParams.get("tab")).toBe(tab);
  await expect(
    page.getByRole("link", { name: "Tenant A Main", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: row })).toBeVisible();
  await expect(page.getByText("Henüz eğitim eklenmedi")).toHaveCount(0);
};

test("text, question-answer and link sources added to the second site keep that site open", async ({
  page,
}) => {
  await page.goto("/app/knowledge");
  await expect(
    page.getByRole("link", { name: "AAA F04 ilk site", exact: true }),
  ).toHaveAttribute("aria-current", "page");

  let form = await openForm(page, "text", "Metin ekle");
  await form.getByLabel("Kaynak adı").fill("F04 metin");
  await form.getByLabel("İçerik").fill("F04 ikinci site metni.");
  await form.getByRole("button", { name: "Eğitime ekle" }).click();
  await expectStayedOnMain(page, "text", "F04 metin");

  form = await openForm(page, "qa", "Soru-cevap ekle");
  await form.getByLabel("Soru").fill("F04 kargo ne kadar?");
  await form.getByLabel("Cevap").fill("F04 kargo ücretsizdir.");
  await form.getByRole("button", { name: "Eğitime ekle" }).click();
  await expectStayedOnMain(page, "qa", "F04 kargo ne kadar?");

  form = await openForm(page, "links", "Web sitesi veya bağlantı ekle");
  await form.getByLabel("Kaynak adı").fill("F04 bağlantı");
  await form.getByLabel("Kaynak türü").selectOption("url");
  await form
    .getByLabel("HTTPS adresi")
    .fill("https://tenant-a.example.test/f04");
  await form.getByRole("button", { name: "Eğitime ekle" }).click();
  await expectStayedOnMain(page, "links", "F04 bağlantı");

  // An error lands on the same site and tab too.
  form = await openForm(page, "links", "Web sitesi veya bağlantı ekle");
  await form.getByLabel("Kaynak adı").fill("F04 izinsiz");
  await form.getByLabel("HTTPS adresi").fill("https://not-verified.example/");
  await form.getByRole("button", { name: "Eğitime ekle" }).click();
  await expect(page.locator("main p[role=alert]")).toContainText(
    "doğrulanmamış",
  );
  expect(new URL(page.url()).searchParams.get("site")).toBe(mainSiteId);

  const { data } = await localDatabase()
    .from("knowledge_sources")
    .select("name, site_id")
    .eq("organization_id", tenantAId)
    .like("name", "F04%");
  expect(data?.map((row) => row.site_id)).toEqual(Array(3).fill(mainSiteId));
});

test("a file added to the second site keeps that site open", async ({
  page,
}) => {
  test.slow(); // validation and storage upload take longer than text
  const form = await openForm(page, "files", "Dosya yükle");
  await form.getByLabel("Kaynak adı").fill("F04 dosya");
  await form.getByLabel("PDF, DOCX, TXT, CSV veya XLSX").setInputFiles({
    name: "f04.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("F04 ikinci site dosyası."),
  });
  await form.getByRole("button", { name: "Eğitime ekle" }).click();
  await page.waitForURL(/[?&](queued|error)=/, { timeout: 30_000 });
  await expectStayedOnMain(page, "files", "F04 dosya");
});
test("another organization's site id is refused and never echoed", async ({
  page,
}) => {
  const form = await openForm(page, "text", "Metin ekle");
  await form.locator('select[name="siteId"]').evaluate((select, id) => {
    (select as HTMLSelectElement).options[0]!.value = id;
    (select as HTMLSelectElement).selectedIndex = 0;
  }, tenantBSiteId);
  await form.getByLabel("Kaynak adı").fill("F04 yabancı");
  await form.getByLabel("İçerik").fill("Başka organizasyona yazılmamalı.");
  await form.getByRole("button", { name: "Eğitime ekle" }).click();

  await expect(page.locator("main p[role=alert]")).toContainText(
    "Site bulunamadı.",
  );
  expect(page.url()).not.toContain(tenantBSiteId);
  expect(new URL(page.url()).searchParams.get("site")).toBeNull();
  const { data } = await localDatabase()
    .from("knowledge_sources")
    .select("id")
    .eq("name", "F04 yabancı");
  expect(data).toEqual([]);
});
