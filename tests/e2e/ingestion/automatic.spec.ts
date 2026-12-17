import { randomUUID } from "node:crypto";
import {
  expect,
  expectAccessible,
  localDatabase,
  ownerAState,
  tenantAId,
  test,
} from "../support";

test.use({ storageState: ownerAState });
const missing = process.env.E2E_INGESTION === "missing";
const site = "a0000000-0000-4000-8000-000000000101";

for (const width of [375, 1440]) {
  test(`automatic ingestion with ${process.env.E2E_INGESTION} at ${width}px`, async ({
    page,
  }) => {
    test.setTimeout(155_000);
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/app/knowledge?tab=text&site=${site}`);
    const title = "Teslimat " + randomUUID().slice(0, 8);
    const summary = page
      .locator("summary")
      .filter({ hasText: "Yeni eğitim ekle" });
    // Wait for hydration so the streamed page cannot replace the focused node.
    await expect
      .poll(() =>
        summary.evaluate((element) =>
          Object.keys(element).some((key) => key.startsWith("__reactProps")),
        ),
      )
      .toBe(true);
    await summary.focus();
    await expect(summary).toBeFocused();
    await summary.press("Enter");
    const form = page.locator("form").filter({ hasText: "Metin ekle" });
    await expect(form).toBeVisible();
    await form.getByLabel("Kaynak adı").fill(title);
    await form
      .getByLabel("İçerik")
      .fill(title + " için teslimat süresi iki iş günüdür.");
    const start = Date.now();
    await form.getByRole("button", { name: "Eğitime ekle" }).click();
    const row = page
      .getByRole("listitem")
      .filter({ has: page.getByRole("heading", { name: title }) });
    await expect(row).toBeVisible();
    // No POST to the worker and no page reload. The scheduler and panel must do both.
    await expect(row).toContainText(
      missing ? "Başarısız: sağlayıcı yapılandırılmadı" : "Eğitim tamamlandı",
      { timeout: 119_000 },
    );
    const elapsedMs = Date.now() - start;
    expect(elapsedMs).toBeLessThan(120_000);
    await expect(row).toContainText("Toplam süre");
    const db = localDatabase();
    const source = await db
      .from("knowledge_sources")
      .select("id,status,publication_status")
      .eq("organization_id", tenantAId)
      .eq("site_id", site)
      .eq("name", title)
      .single();
    expect(source.error).toBeNull();
    expect(source.data).toMatchObject({
      status: missing ? "failed" : "ready",
      publication_status: "draft",
    });
    const id = source.data!.id;
    const job = await db
      .from("ingestion_jobs")
      .select("status,attempt_count,last_error_code")
      .eq("source_id", id)
      .single();
    expect(job.data).toEqual({
      status: missing ? "failed" : "ready",
      attempt_count: 1,
      last_error_code: missing ? "EMBEDDING_PROVIDER_UNAVAILABLE" : null,
    });
    const chunks = await db
      .from("chunks")
      .select("embedding_model,embedding")
      .eq("source_id", id);
    expect(chunks.error).toBeNull();
    if (missing) {
      expect(chunks.data).toHaveLength(0);
      await expect(
        row.getByRole("button", { name: "Yeniden dene" }),
      ).toBeVisible();
    } else {
      await expect(row).toContainText("1 parça");
      expect(chunks.data).toHaveLength(1);
      expect(chunks.data![0]!.embedding_model).toBe(
        "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
      );
      expect(JSON.parse(String(chunks.data![0]!.embedding))).toHaveLength(384);
    }
    console.log(`F02 ${width}px ${elapsedMs}ms chunks=${chunks.data!.length}`);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await expectAccessible(page);
    await page.screenshot({
      path: `test-results/screens/f02-${process.env.E2E_INGESTION}-${width}.png`,
      fullPage: true,
    });
  });
}
