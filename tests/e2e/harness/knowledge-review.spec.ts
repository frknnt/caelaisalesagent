import { createHash, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";

import type { Page } from "@playwright/test";

import {
  expect,
  expectAccessible,
  localDatabase,
  tenantAId,
  test,
} from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

const siteId = "a0000000-0000-4000-8000-000000000101";
const ownerId = "a1111111-1111-4111-8111-111111111111";
const sha = (value: string) => createHash("sha256").update(value).digest("hex");

test.beforeEach(async () => {
  const { error } = await localDatabase()
    .from("knowledge_sources")
    .delete()
    .eq("organization_id", tenantAId);
  expect(error).toBeNull();
});

/** Worker stand-in: claims the pending job and stores the fetched lines. */
async function crawl(sourceId: string) {
  const db = localDatabase();
  const job = await db
    .from("ingestion_jobs")
    .select("id,version_id,queue_message_id")
    .eq("source_id", sourceId)
    .eq("status", "pending")
    .single();
  expect(job.error).toBeNull();
  const messageId = job.data!.queue_message_id ?? 1;
  expect(
    (
      await db
        .from("ingestion_jobs")
        .update({
          status: "processing",
          attempt_count: 1,
          queue_message_id: messageId,
        })
        .eq("id", job.data!.id)
    ).error,
  ).toBeNull();
  return { jobId: job.data!.id, versionId: job.data!.version_id, messageId };
}

async function store(sourceId: string, lines: string[]) {
  const db = localDatabase();
  const { jobId, versionId, messageId } = await crawl(sourceId);
  const documentId = randomUUID();
  expect(
    (
      await db.from("documents").insert({
        id: documentId,
        organization_id: tenantAId,
        site_id: siteId,
        source_id: sourceId,
        version_id: versionId,
        title: "Page",
        mime_type: "text/html",
        byte_size: 64,
        content_sha256: sha(lines.join("|")),
      })
    ).error,
  ).toBeNull();
  expect(
    (
      await db.from("chunks").insert(
        lines.map((content, ordinal) => ({
          organization_id: tenantAId,
          site_id: siteId,
          source_id: sourceId,
          version_id: versionId,
          document_id: documentId,
          ordinal,
          content,
          content_sha256: sha(content),
          has_price: /\d\s?TL/.test(content),
          price_line_numbers: /\d\s?TL/.test(content) ? [1] : [],
        })),
      )
    ).error,
  ).toBeNull();
  const done = await db.rpc("complete_ingestion_job", {
    p_job_id: jobId,
    p_message_id: messageId,
  });
  expect(done.error).toBeNull();
  return versionId;
}

/** An approved URL source serving the given lines, as after a human approval. */
async function approvedSource(name: string, path: string, lines: string[]) {
  const db = localDatabase();
  const sourceId = randomUUID();
  const versionId = randomUUID();
  expect(
    (
      await db.from("knowledge_sources").insert({
        id: sourceId,
        organization_id: tenantAId,
        site_id: siteId,
        source_type: "url",
        name,
        source_key: sha(sourceId),
        canonical_url: `https://a.example.test/${path}`,
        created_by: ownerId,
      })
    ).error,
  ).toBeNull();
  expect(
    (
      await db.from("knowledge_versions").insert({
        id: versionId,
        organization_id: tenantAId,
        site_id: siteId,
        source_id: sourceId,
        version_number: 1,
        content_sha256: sha(versionId),
        status: "processing",
        created_by: ownerId,
      })
    ).error,
  ).toBeNull();
  expect(
    (
      await db.from("ingestion_jobs").insert({
        organization_id: tenantAId,
        site_id: siteId,
        source_id: sourceId,
        version_id: versionId,
        status: "pending",
        idempotency_key: sha(`job-${versionId}`),
      })
    ).error,
  ).toBeNull();
  await store(sourceId, lines);
  expect(
    (
      await db
        .from("knowledge_sources")
        .update({
          publication_status: "approved",
          approved_version_id: versionId,
          approved_at: new Date().toISOString(),
          approved_by: ownerId,
        })
        .eq("id", sourceId)
    ).error,
  ).toBeNull();
  return { sourceId, versionId };
}

async function servedVersion(sourceId: string) {
  const { data, error } = await localDatabase()
    .from("knowledge_sources")
    .select("current_version_id,publication_status,status,freshness_ttl")
    .eq("id", sourceId)
    .single();
  expect(error).toBeNull();
  return data!;
}

function card(page: Page, title: string) {
  return page.getByRole("region", { name: title, exact: true });
}

async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
}

for (const width of [375, 1440])
  test(`recrawled content waits for human review at ${width}px`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: width === 375 ? 812 : 1000 });
    const pricing = await approvedSource("Pricing page", "pricing", [
      "Başlangıç paketi aylık 1.500 TL.",
      "Kurulum 3 gün sürer.",
    ]);
    const campaign = await approvedSource("Campaign page", "campaign", [
      "Başlangıç paketi aylık 1.200 TL.",
      "Kurumsal paket 4.000 TL.",
    ]);

    // Gap report: a real price conflict, and no false conflict for another plan.
    await page.goto(`/app/knowledge/review?site=${siteId}`);
    await expect(
      page.getByRole("heading", { name: "Bilgi inceleme", level: 1 }),
    ).toBeVisible();
    const conflicts = page.getByRole("region", {
      name: "Yayındaki kaynaklar arasındaki çelişkiler",
    });
    await expect(conflicts.getByText("Fiyat çelişkisi")).toHaveCount(1);
    await expect(conflicts).toContainText("1.500 TL");
    await expect(conflicts).toContainText("1.200 TL");
    await expect(conflicts).not.toContainText("4.000");
    await expect(conflicts.getByRole("note")).toContainText(
      "temsilci fiyat belirtmez",
    );
    await expect(
      page.getByText("Son 30 günde yanıtsız soru yok."),
    ).toBeVisible();
    await expect(page.getByText("Bekleyen değişiklik yok.")).toBeVisible();

    // Freshness schedule.
    const schedule = page.getByRole("form", {
      name: "Pricing page için tarama takvimi",
    });
    await schedule.getByLabel("Yeniden tarama sıklığı").selectOption("168");
    await schedule.getByRole("button", { name: "Kaydet" }).click();
    await expect(page.getByRole("status")).toContainText(
      "Güncellik takvimi kaydedildi",
    );
    expect((await servedVersion(pricing.sourceId)).freshness_ttl).toBe(
      "168:00:00",
    );

    // Approved recrawl: a price change becomes a pending candidate only.
    await page
      .getByRole("button", {
        name: "Pricing page kaynağını inceleme için yeniden tara",
      })
      .click();
    await expect(page.getByRole("status")).toContainText(
      "Yeniden tarama kuyruğa alındı",
    );
    const candidate = await store(pricing.sourceId, [
      "Başlangıç paketi aylık 1.750 TL.",
      "Kurulum 3 gün sürer.",
    ]);
    expect((await servedVersion(pricing.sourceId)).current_version_id).toBe(
      pricing.versionId,
    );
    await page.reload();
    const review = card(page, "Pricing page – içerik değişti");
    await expect(review.getByText("yüksek · Fiyat değişikliği")).toBeVisible();
    await expect(
      review.getByRole("region", {
        name: "Pricing page değişiklik önizlemesi",
      }),
    ).toContainText("1.750 TL");
    await expect(
      review.getByRole("region", {
        name: "Pricing page değişiklik önizlemesi",
      }),
    ).toContainText("1.500 TL");
    await expectAccessible(page);
    await noOverflow(page);
    const dir = "docs/evidence/P5.4/screenshots";
    await mkdir(dir, { recursive: true });
    await page.screenshot({
      path: `${dir}/review-pending-${width}.png`,
      fullPage: true,
    });

    const approve = review.getByRole("form", {
      name: "Pricing page değişikliğini onayla",
    });
    await approve.getByLabel("Fiyat değişikliği riskini inceledim").check();
    await approve.getByLabel("İnceleme notu").fill("New price confirmed");
    await approve.getByRole("button", { name: "Değişikliği onayla" }).click();
    await expect(page.getByRole("status")).toContainText(
      "Değişiklik onaylandı",
    );
    expect((await servedVersion(pricing.sourceId)).current_version_id).toBe(
      candidate,
    );

    // Rollback returns the previously approved version.
    const approved = card(page, "Pricing page – içerik değişti");
    const rollback = approved.getByRole("form", {
      name: "Pricing page değişikliğini geri al",
    });
    await rollback.getByLabel("Geri alma gerekçesi").fill("Price not live yet");
    await rollback.getByRole("button", { name: "Geri al" }).click();
    await expect(page.getByRole("status")).toContainText(
      "Daha önce onaylanan sürüme geri dönüldü",
    );
    expect((await servedVersion(pricing.sourceId)).current_version_id).toBe(
      pricing.versionId,
    );

    // Deleted page: removal review, out of retrieval until decided.
    await page
      .getByRole("button", {
        name: "Campaign page kaynağını inceleme için yeniden tara",
      })
      .click();
    await expect(page.getByRole("status")).toContainText(
      "Yeniden tarama kuyruğa alındı",
    );
    const gone = await crawl(campaign.sourceId);
    const failed = await localDatabase().rpc("fail_ingestion_job", {
      p_job_id: gone.jobId,
      p_message_id: gone.messageId,
      p_error_code: "CRAWL_PAGE_GONE",
      p_retryable: false,
    });
    expect(failed.error).toBeNull();
    expect((await servedVersion(campaign.sourceId)).status).toBe("failed");
    await page.reload();
    const removal = card(page, "Campaign page – sayfa kaldırıldı");
    await expect(removal.getByText("yüksek · Sayfa kaldırıldı")).toBeVisible();
    await expect(page.getByText("değişiklik inceleme bekliyor")).toBeVisible();
    const remove = removal.getByRole("form", {
      name: "Campaign page değişikliğini onayla",
    });
    for (const box of await remove.getByRole("checkbox").all())
      await box.check();
    await remove.getByLabel("İnceleme notu").fill("Campaign ended");
    await remove.getByRole("button", { name: "Kaldırmayı onayla" }).click();
    await expect(page.getByRole("status")).toContainText(
      "Değişiklik onaylandı",
    );
    expect((await servedVersion(campaign.sourceId)).publication_status).toBe(
      "disabled",
    );
    await expect(
      page.getByText("Çelişen fiyat, yüzde veya süre yok."),
    ).toBeVisible();
    await expectAccessible(page);
    await noOverflow(page);
    await page.screenshot({
      path: `${dir}/review-decided-${width}.png`,
      fullPage: true,
    });
  });
