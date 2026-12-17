import { mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";

import type { Page } from "@playwright/test";

import { expect, expectAccessible, test } from "../support";
import { localDatabase, tenantAId } from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

const siteId = "a0000000-0000-4000-8000-000000000101";
const unique = () =>
  `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

async function schemaRow(name: string) {
  const { data, error } = await localDatabase()
    .from("conversion_schemas")
    .select("id,published_version_id,draft_version_id")
    .eq("site_id", siteId)
    .eq("name", name);
  expect(error).toBeNull();
  return data ?? [];
}

async function publishedDefinition(versionId: string) {
  const { data, error } = await localDatabase()
    .from("conversion_schema_versions")
    .select("version_number,state,definition")
    .eq("id", versionId)
    .single();
  expect(error).toBeNull();
  return data!;
}

/** The proposal card whose caption names this form. */
function proposalCard(page: Page, origin: string, name: string) {
  return page
    .getByRole("region")
    .filter({
      hasText: `${origin} · ${name} · ${origin === "İstekten forma" ? "demo" : "cael-analytics"} tarafından oluşturuldu`,
    })
    .last();
}

async function draftFromPrompt(page: Page, name: string, prompt: string) {
  await page.goto(`/app/improvements?site=${siteId}`);
  await page.getByLabel("Form hangi bilgileri toplamalı?").fill(prompt);
  await page.getByLabel("Yeni form adı").fill(name);
  await page
    .getByRole("button", { name: "Taslak oluştur", exact: true })
    .click();
  await expect(
    page.getByText(
      "Taslak oluşturuldu. Ziyaretçiler için hiçbir şey değişmedi",
    ),
  ).toBeVisible();
  return proposalCard(page, "İstekten forma", name);
}

async function approve(
  card: ReturnType<typeof proposalCard>,
  risks: string[],
  note: string,
) {
  const form = card.getByRole("form", { name: / yayınla$/ });
  for (const risk of risks)
    await form.getByLabel(`${risk} riskini inceledim`).check();
  await form.getByLabel("İnceleme notu").fill(note);
  await form.getByRole("button", { name: "Onayla ve yayınla" }).click();
}

for (const width of [375, 1440])
  test(`prompt draft stays a draft until a human publishes it at ${width}px`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: width === 375 ? 812 : 1000 });
    const name = `E2E prompt ${width} ${unique()}`;
    const card = await draftFromPrompt(
      page,
      name,
      "Lead form with budget, kimlik number and KVKK marketing consent",
    );

    await expect(card.getByText("Taslak – inceleme bekliyor")).toBeVisible();
    await expect(card.getByText("yüksek · hassas alan")).toBeVisible();
    await expect(card.getByText("yüksek · onay değişti")).toBeVisible();
    await expect(
      card
        .getByRole("region", { name: /farkı$/ })
        .getByText("fields.national_id"),
    ).toBeVisible();
    await expect(card.getByText(/^Kalite \d+\/100/)).toBeVisible();
    // No auto publish: the AI draft created no form yet.
    expect(await schemaRow(name)).toHaveLength(0);

    await expectAccessible(page);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      ),
    ).toBe(false);
    await mkdir("docs/evidence/P5.3/screenshots", { recursive: true });
    await page.screenshot({
      path: `docs/evidence/P5.3/screenshots/improvements-${width}.png`,
      fullPage: true,
    });

    // Every risk must be acknowledged before the browser submits.
    const form = card.getByRole("form", { name: / yayınla$/ });
    await form.getByLabel("İnceleme notu").fill("Checked fields with legal");
    await form.getByRole("button", { name: "Onayla ve yayınla" }).click();
    expect(await schemaRow(name)).toHaveLength(0);

    await approve(
      card,
      ["hassas alan", "onay değişti"],
      "Checked fields with legal",
    );
    await expect(
      page.getByText("Yeni form sürümü olarak yayınlandı."),
    ).toBeVisible();
    const [row] = await schemaRow(name);
    expect(row?.published_version_id).toBeTruthy();
    expect(
      (await publishedDefinition(row!.published_version_id!)).version_number,
    ).toBe(1);
  });

test("an evidence-backed suggestion is published as a new version and rolled back", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const name = `E2E suggestion ${unique()}`;
  const card = await draftFromPrompt(
    page,
    name,
    "Simple lead form for consulting",
  );
  await approve(card, [], "First version reviewed");
  await expect(
    page.getByText("Yeni form sürümü olarak yayınlandı."),
  ).toBeVisible();
  const [first] = await schemaRow(name);
  const firstVersion = first!.published_version_id!;

  // 40 visitors see the required "need" question and 36 leave it.
  const database = localDatabase();
  const now = new Date().toISOString();
  await Promise.all(
    Array.from({ length: 40 }, async (_, index) => {
      const { error } = await database.rpc("record_analytics_event", {
        p_id: randomUUID(),
        p_organization_id: tenantAId,
        p_site_id: siteId,
        p_event_type: "field",
        p_session_id: randomUUID(),
        p_lead_id: null as unknown as string,
        p_surface: "inline",
        p_campaign: null as unknown as string,
        p_field_key: "need",
        p_properties: { outcome: index < 4 ? "completed" : "abandoned" },
        p_occurred_at: now,
      });
      expect(error).toBeNull();
    }),
  );

  await page.goto(`/app/improvements?site=${siteId}`);
  const group = page.getByRole("group", { name: `${name} için öneriler` });
  await expect(group.getByText(/Kanıt: soru ayrılma oranı/)).toBeVisible();
  await group.getByRole("button", { name: "need için taslak oluştur" }).click();
  await expect(
    page.getByText(
      "Taslak oluşturuldu. Ziyaretçiler için hiçbir şey değişmedi",
    ),
  ).toBeVisible();
  const suggestion = proposalCard(page, "Analiz önerisi", name);
  await expect(suggestion.getByText(/örneklem \d+, aralık/)).toBeVisible();
  await expect(
    suggestion
      .getByRole("region", { name: /farkı$/ })
      .getByText("fields.need.required"),
  ).toBeVisible();
  // Still on the first version until a human approves.
  expect((await schemaRow(name))[0]?.published_version_id).toBe(firstVersion);

  await approve(suggestion, [], "Drop-off evidence reviewed");
  await expect(
    page.getByText("Yeni form sürümü olarak yayınlandı."),
  ).toBeVisible();
  const second = (await schemaRow(name))[0]!.published_version_id!;
  expect(second).not.toBe(firstVersion);
  const secondDefinition = await publishedDefinition(second);
  expect(secondDefinition.version_number).toBe(2);
  expect(
    (
      secondDefinition.definition as {
        fields: Array<{ id: string; required: boolean }>;
      }
    ).fields.find((field) => field.id === "need")?.required,
  ).toBe(false);

  const published = proposalCard(page, "Analiz önerisi", name);
  const rollback = published.getByRole("form", { name: / geri al$/ });
  await rollback.getByLabel("Geri alma nedeni").fill("Lead quality dropped");
  await rollback.getByRole("button", { name: "Geri al" }).click();
  await expect(
    page.getByText("Önceki yayınlanmış sürüme geri dönüldü."),
  ).toBeVisible();
  await expect(
    proposalCard(page, "Analiz önerisi", name).getByText("Geri alındı", {
      exact: true,
    }),
  ).toBeVisible();
  expect((await schemaRow(name))[0]?.published_version_id).toBe(firstVersion);
});
