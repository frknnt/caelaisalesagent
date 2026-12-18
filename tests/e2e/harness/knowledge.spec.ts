import { mkdir } from "node:fs/promises";

import { knowledgeWorkerTestToken } from "../../../scripts/e2e-environment.mjs";
import {
  expect,
  expectAccessible,
  localDatabase,
  signIn,
  test,
} from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

test.beforeEach(async () => {
  const database = localDatabase();
  await database
    .from("knowledge_sources")
    .delete()
    .eq("organization_id", "a0000000-0000-4000-8000-000000000001");
});

test("source status, duplicate prevention, failure and safe retry are visible", async ({
  page,
}) => {
  await page.goto("/app/knowledge?tab=text");
  await expect(
    page.getByRole("heading", { name: "Eğitim", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Henüz eğitim eklenmedi")).toBeVisible();
  const recrawlDenied = await page.request.post(
    "/api/internal/ingestion/recrawl",
  );
  expect(recrawlDenied.status()).toBe(404);

  await page
    .locator("details:not([open]) summary")
    .filter({ hasText: "Yeni eğitim ekle" })
    .click();
  const manualForm = page.locator("form").filter({ hasText: "Metin ekle" });
  await manualForm.getByLabel("Kaynak adı").fill("Pricing FAQ");
  await manualForm
    .getByLabel("İçerik")
    .fill("Email sales@example.test\nPrice 100 TL");
  await manualForm.getByRole("button", { name: "Eğitime ekle" }).click();
  await expect(page.getByRole("status")).toContainText(
    "eğitim kuyruğuna alındı",
  );
  await expect(
    page.getByRole("heading", { name: "Pricing FAQ" }),
  ).toBeVisible();
  await expect(
    page.locator("li").getByText("Bekliyor", { exact: true }),
  ).toBeVisible();

  let processed = false;
  for (let attempt = 0; attempt < 5 && !processed; attempt += 1) {
    const response = await page.request.post("/api/internal/ingestion", {
      headers: { authorization: `Bearer ${knowledgeWorkerTestToken}` },
    });
    expect(response.ok()).toBe(true);
    processed = Boolean((await response.json()).processed);
  }
  expect(processed).toBe(true);
  await page.reload();
  await expect(
    page.locator("li").getByText("Eğitim tamamlandı", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Güncel", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Yayınla", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "yayın durumu güncellendi",
  );
  await expect(
    page.locator("li").getByText("Yayında", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Devre dışı bırak" }).click();
  await expect(
    page.locator("li").getByText("Devre dışı", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Taslağa taşı" }).click();
  await expect(
    page.locator("li").getByText("Taslak", { exact: true }),
  ).toBeVisible();

  await page.reload();
  await page.locator("summary").filter({ hasText: "Yeni eğitim ekle" }).click();
  const duplicateForm = page.locator("form").filter({ hasText: "Metin ekle" });
  await duplicateForm.getByLabel("Kaynak adı").fill("Pricing FAQ copy");
  await duplicateForm
    .getByLabel("İçerik")
    .fill("Email sales@example.test\nPrice 100 TL");
  await duplicateForm.getByRole("button", { name: "Eğitime ekle" }).click();
  await expect(page.getByRole("status")).toContainText(
    "yinelenen kayıt oluşturulmadı",
  );

  const database = localDatabase();
  const { data: source } = await database
    .from("knowledge_sources")
    .select("id")
    .eq("organization_id", "a0000000-0000-4000-8000-000000000001")
    .single();
  expect(source).toBeTruthy();
  const { data: job } = await database
    .from("ingestion_jobs")
    .select("id")
    .eq("source_id", source?.id ?? "")
    .single();
  await database
    .from("ingestion_jobs")
    .update({ status: "processing", progress: 40 })
    .eq("id", job?.id ?? "");
  await database
    .from("knowledge_sources")
    .update({ status: "processing", progress: 40 })
    .eq("id", source?.id ?? "");

  await page.reload();
  await expect(
    page.locator("li").getByText("İşleniyor", { exact: true }),
  ).toBeVisible();
  await database
    .from("ingestion_jobs")
    .update({ status: "failed", last_error_code: "CORRUPT_DOCUMENT" })
    .eq("id", job?.id ?? "");
  await database
    .from("knowledge_sources")
    .update({ status: "failed", latest_error_code: "CORRUPT_DOCUMENT" })
    .eq("id", source?.id ?? "");
  await page.reload();
  await expect(
    page.locator("li").getByText("Başarısız", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Hata: CORRUPT_DOCUMENT")).toBeVisible();
  await page.getByRole("button", { name: "Yeniden dene" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Başarısız iş yeniden kuyruğa alındı",
  );
  await expect(
    page.locator("li").getByText("Bekliyor", { exact: true }),
  ).toBeVisible();

  await page.goto("/app/knowledge?error=CORRUPT_DOCUMENT");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "CORRUPT_DOCUMENT",
  );
  await expectAccessible(page);
});

test("knowledge UI is keyboard reachable and does not overflow at 320px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/app/knowledge");
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await expectAccessible(page);
});

test("approved freshness controls fit every required viewport", async ({
  page,
}) => {
  const database = localDatabase();
  const sourceId = "d1000000-0000-4000-8000-000000000001";
  const versionId = "d2000000-0000-4000-8000-000000000001";
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 86_400_000).toISOString();
  const { error: sourceError } = await database
    .from("knowledge_sources")
    .insert({
      id: sourceId,
      organization_id: "a0000000-0000-4000-8000-000000000001",
      site_id: "a0000000-0000-4000-8000-000000000101",
      source_type: "url",
      name: "Approved refund policy",
      source_key: "9".repeat(64),
      canonical_url: "https://tenant-a.example.test/refunds",
      status: "ready",
      progress: 100,
      created_by: "a1111111-1111-4111-8111-111111111111",
      publication_status: "approved",
      approved_at: now.toISOString(),
      approved_by: "a1111111-1111-4111-8111-111111111111",
      freshness_checked_at: now.toISOString(),
      fresh_until: tomorrow,
      next_recrawl_at: tomorrow,
    });
  expect(sourceError).toBeNull();
  const { error: versionError } = await database
    .from("knowledge_versions")
    .insert({
      id: versionId,
      organization_id: "a0000000-0000-4000-8000-000000000001",
      site_id: "a0000000-0000-4000-8000-000000000101",
      source_id: sourceId,
      version_number: 1,
      content_sha256: "8".repeat(64),
      status: "ready",
      extracted_at: now.toISOString(),
      created_by: "a1111111-1111-4111-8111-111111111111",
    });
  expect(versionError).toBeNull();
  const { error: activateError } = await database
    .from("knowledge_sources")
    .update({ current_version_id: versionId })
    .eq("id", sourceId);
  expect(activateError).toBeNull();

  await mkdir("docs/evidence/P1.2/screenshots", { recursive: true });
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/app/knowledge?site=a0000000-0000-4000-8000-000000000101`);
    await expect(
      page.locator("li").getByText("Yayında", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Güncel", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Devre dışı bırak" }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("listitem")
        .filter({ hasText: "Approved refund policy" })
        .getByRole("button", { name: "Yeniden eğit" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await expectAccessible(page);
    await page.screenshot({
      path: `docs/evidence/P1.2/screenshots/knowledge-${width}.png`,
      fullPage: true,
    });
  }
});

async function login(page: import("@playwright/test").Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await signIn(page, email);
  await page.waitForURL(/\/app/);
}

async function runWorker(page: import("@playwright/test").Page) {
  let processed = false;
  for (let attempt = 0; attempt < 5 && !processed; attempt += 1) {
    const response = await page.request.post("/api/internal/ingestion", {
      headers: { authorization: `Bearer ${knowledgeWorkerTestToken}` },
    });
    expect(response.ok()).toBe(true);
    processed = Boolean((await response.json()).processed);
  }
  expect(processed).toBe(true);
}

test("ChatLab tabs: question-answer, size, optimizer and bulk delete", async ({
  page,
}) => {
  await page.goto("/app/knowledge");
  const tabs = page.getByRole("navigation", { name: "Eğitim türleri" });
  for (const label of [
    "Bağlantılar",
    "Dosyalar",
    "Soru-cevap",
    "Metin",
    "Düzeltmeler",
    "E-ticaret kataloğu",
  ])
    await expect(
      tabs.getByRole("link", { name: new RegExp(label) }),
    ).toBeVisible();
  await expect(tabs.getByRole("link", { name: /Bağlantılar/ })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // Question-answer becomes one FAQ source and the answer lands on the tab.
  await tabs.getByRole("link", { name: /Soru-cevap/ }).click();
  await expect(page).toHaveURL(/tab=qa/);
  await page
    .locator("details:not([open]) summary")
    .filter({ hasText: "Yeni eğitim ekle" })
    .click();
  const qaForm = page.locator("form").filter({ hasText: "Soru-cevap ekle" });
  await qaForm.getByLabel("Soru").fill("a");
  await qaForm.getByLabel("Cevap").fill("Kısa");
  await expect(qaForm.getByLabel("Soru")).toHaveAttribute("minlength", "2");
  await qaForm.getByLabel("Soru").fill("Kargo ücreti ne kadar?");
  await qaForm
    .getByLabel("Cevap")
    .fill("Türkiye içi kargo 50 TL, 1000 TL üzeri siparişte ücretsiz.");
  await qaForm.getByRole("button", { name: "Eğitime ekle" }).click();
  await expect(page).toHaveURL(/tab=qa&queued=1/);
  await expect(
    page.getByRole("heading", { name: "Kargo ücreti ne kadar?" }),
  ).toBeVisible();
  await runWorker(page);
  await page.reload();
  await expect(page.getByText(/\d+ karakter · 1 parça/)).toBeVisible();
  await page.getByRole("button", { name: "Yayınla", exact: true }).click();
  await expect(page).toHaveURL(/tab=qa&lifecycle=approved/);

  // The optimizer finds the approved answer for a visitor message.
  await page.getByRole("link", { name: "Bilgi tabanı optimizasyonu" }).click();
  await expect(page).toHaveURL(/tab=optimizer/);
  await page.getByLabel("Ziyaretçi mesajı").fill("kargo ücreti");
  await page.getByRole("button", { name: "Kaynakları bul" }).click();
  const found = page.getByRole("list", { name: "Bulunan kaynak parçaları" });
  await expect(found).toContainText("Kargo ücreti ne kadar?");
  await expect(found).toContainText("50 TL");
  await page.getByLabel("Ziyaretçi mesajı").fill("zzqx yokboyle");
  await page.getByRole("button", { name: "Kaynakları bul" }).click();
  await expect(page.getByRole("status")).toContainText("eşleşme yok");
  await expectAccessible(page);

  await page.goto("/app/knowledge?tab=corrections");
  await expect(page.getByText("Henüz düzeltme yok")).toBeVisible();

  // Bulk delete needs the confirmation box.
  await page.goto("/app/knowledge?tab=qa");
  await page
    .getByRole("checkbox", { name: "Kargo ücreti ne kadar? seç" })
    .check();
  await page.getByRole("button", { name: "Sil", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Silme onayını işaretleyin",
  );
  await page
    .getByRole("checkbox", { name: "Kargo ücreti ne kadar? seç" })
    .check();
  await page.getByRole("checkbox", { name: "Silmeyi onayla" }).check();
  await page.getByRole("button", { name: "Sil", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("1 kaynak silindi.");
  await expect(page).toHaveURL(/tab=qa/);
  const { count } = await localDatabase()
    .from("knowledge_sources")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", "a0000000-0000-4000-8000-000000000001");
  expect(count).toBe(0);
});

test("a viewer reads sources but cannot add, select or delete", async ({
  page,
}) => {
  await localDatabase()
    .from("knowledge_sources")
    .insert({
      organization_id: "a0000000-0000-4000-8000-000000000001",
      site_id: "a0000000-0000-4000-8000-000000000101",
      source_type: "manual",
      name: "Viewer visible text",
      source_key: "5".repeat(64),
      status: "ready",
      progress: 100,
      created_by: "a1111111-1111-4111-8111-111111111111",
    });
  await login(page, "member-a@example.test");
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(
    "/app/knowledge?site=a0000000-0000-4000-8000-000000000101&tab=text",
  );
  await expect(
    page.getByRole("heading", { name: "Viewer visible text" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Eğitime ekle" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Sil", exact: true }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await expectAccessible(page);
  await mkdir("docs/evidence/knowledge-tabs", { recursive: true });
  await page.screenshot({
    path: "docs/evidence/knowledge-tabs/viewer-375.png",
    fullPage: true,
  });
});
