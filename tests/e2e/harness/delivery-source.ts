import type { Page } from "@playwright/test";
import {
  knowledgeWorkerTestToken,
  serverUrl,
} from "../../../scripts/e2e-environment.mjs";
import { localDatabase, tenantAId as tenantA } from "../support";
import { test as widgetTest, expect, siteA } from "../widget/widget-support";

const app = serverUrl("harness");
const sourceText =
  "Teslimat süresi 2 iş günüdür. Siparişler aynı gün kargoya verilir. Kargo ücretsizdir. İade süresi 14 gündür.";

async function addApprovedSource(page: Page) {
  await page.goto(`${app}/app/knowledge?site=${siteA}&tab=text`);
  await page.locator("summary").filter({ hasText: "Yeni eğitim ekle" }).click();
  const form = page.locator("form").filter({ hasText: "Metin ekle" });
  await form.locator('select[name="siteId"]').selectOption(siteA);
  await form.getByLabel("Kaynak adı").fill("Teslimat SSS");
  await form.getByLabel("İçerik").fill(sourceText);
  await form.getByRole("button", { name: "Eğitime ekle" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Kaynak eğitim kuyruğuna alındı.",
  );
  const source = await localDatabase()
    .from("knowledge_sources")
    .select("id")
    .eq("organization_id", tenantA)
    .eq("site_id", siteA)
    .eq("name", "Teslimat SSS")
    .single();
  expect(source.error).toBeNull();
  const sourceId = source.data!.id;
  let processed = false;
  for (let attempt = 0; attempt < 5 && !processed; attempt += 1) {
    const response = await page.request.post(`${app}/api/internal/ingestion`, {
      headers: { authorization: `Bearer ${knowledgeWorkerTestToken}` },
    });
    expect(response.ok()).toBe(true);
    const status = await localDatabase()
      .from("knowledge_sources")
      .select("status")
      .eq("id", sourceId)
      .single();
    expect(status.error).toBeNull();
    processed = status.data?.status === "ready";
  }
  expect(processed).toBe(true);
  await page.reload();
  const row = page.getByRole("listitem").filter({ hasText: "Teslimat SSS" });
  await row.getByRole("button", { name: "Yayınla", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "Kaynağın yayın durumu güncellendi.",
  );
  await expect(
    row.locator("span").filter({ hasText: /^Yayında$/ }),
  ).toBeVisible();
  return sourceId;
}

// A prior settings test may have published an agent with an empty source list.
// Attach only the source approved by this test to the local demo version.
export const test = widgetTest.extend<{ deliverySource: string }>({
  deliverySource: async ({ page }, provide) => {
    const db = localDatabase();
    const id = await addApprovedSource(page);
    try {
      const agent = await db
        .from("agents")
        .select("published_version_id")
        .eq("organization_id", tenantA)
        .eq("site_id", siteA)
        .maybeSingle();
      expect(agent.error).toBeNull();
      const version = agent.data?.published_version_id;
      if (version) {
        const link = await db.from("agent_version_sources").insert({
          version_id: version,
          source_id: id,
          site_id: siteA,
          organization_id: tenantA,
        });
        expect(link.error).toBeNull();
      }
      await provide(id);
    } finally {
      const unlink = await db
        .from("agent_version_sources")
        .delete()
        .eq("source_id", id)
        .eq("site_id", siteA);
      expect(unlink.error).toBeNull();
      const removed = await db
        .from("knowledge_sources")
        .delete()
        .eq("id", id)
        .eq("site_id", siteA);
      expect(removed.error).toBeNull();
    }
  },
});
