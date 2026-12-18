import { mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";

import type { Page } from "@playwright/test";

import type { Json } from "@/db/database.types";

import {
  expect,
  expectAccessible,
  localDatabase,
  signIn,
  tenantAId,
  test,
} from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

const siteA = "a0000000-0000-4000-8000-000000000101";
const ownerAId = "a1111111-1111-4111-8111-111111111111";
const ownerBId = "b1111111-1111-4111-8111-111111111111";
const unique = () =>
  `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

const definition = (label = "Work email") => ({
  contractVersion: 1,
  title: "Canvas lead",
  steps: [
    {
      id: "contact_step",
      title: "Contact",
      fieldIds: ["work_email", "interest"],
    },
    { id: "needs_step", title: "Needs", fieldIds: ["details"] },
  ],
  fields: [
    { id: "work_email", type: "email", label, required: true },
    {
      id: "interest",
      type: "select",
      label: "Interest",
      required: true,
      options: [
        { value: "demo", label: "Demo" },
        { value: "pricing", label: "Pricing" },
      ],
    },
    {
      id: "details",
      type: "textarea",
      label: "Details",
      required: false,
      conditions: [{ fieldId: "interest", operator: "equals", value: "demo" }],
    },
  ],
  successAction: { type: "message", message: "Thanks, we will reply." },
});

/** A draft form created the way the P2.1 editor stores it. */
async function seedForm(name: string, label?: string) {
  const db = localDatabase();
  const schemaId = randomUUID();
  const versionId = randomUUID();
  const schema = await db.from("conversion_schemas").insert({
    id: schemaId,
    organization_id: tenantAId,
    site_id: siteA,
    name,
    created_by: ownerAId,
  });
  expect(schema.error).toBeNull();
  const version = await db.from("conversion_schema_versions").insert({
    id: versionId,
    schema_id: schemaId,
    organization_id: tenantAId,
    site_id: siteA,
    version_number: 1,
    state: "draft",
    definition: definition(label) as unknown as NonNullable<Json>,
    created_by: ownerAId,
  });
  expect(version.error).toBeNull();
  const link = await db
    .from("conversion_schemas")
    .update({ draft_version_id: versionId })
    .eq("id", schemaId);
  expect(link.error).toBeNull();
  return { schemaId, versionId };
}

async function seedConnector(name: string) {
  const id = randomUUID();
  const { error } = await localDatabase().from("connector_configs").insert({
    id,
    organization_id: tenantAId,
    kind: "webhook",
    name,
    endpoint_url: "https://hook.example.test/flow",
    vault_secret_id: randomUUID(),
  });
  expect(error).toBeNull();
  return id;
}

async function schemaState(schemaId: string) {
  const { data } = await localDatabase()
    .from("conversion_schemas")
    .select("draft_version_id,published_version_id")
    .eq("id", schemaId)
    .single();
  return data!;
}

const node = (page: Page, name: string | RegExp) =>
  page
    .getByRole("list", { name: "Akış düğümleri" })
    .getByRole("button", { name });

for (const width of [375, 1440])
  test(`canvas shows an existing form without changing it at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 1000 });
    const name = `E2E canvas ${width} ${unique()}`;
    const { schemaId, versionId } = await seedForm(name);
    await page.goto(`/app/flows?site=${siteA}&schema=${schemaId}`);
    for (const label of [
      "Mesaj: Contact",
      "Alan: Work email",
      "Koşul: “Details” alanını göster",
      "Yönlendirme: Tamamla",
    ])
      await expect(node(page, label)).toBeVisible();
    await expect(page.getByText("Sorun yok: döngü, çıkmaz")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Taslağı kaydet" }),
    ).toBeDisabled();
    await expectAccessible(page);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      ),
    ).toBe(false);
    await mkdir("docs/evidence/P6.3/screenshots", { recursive: true });
    await page.screenshot({
      path: `docs/evidence/P6.3/screenshots/canvas-${width}.png`,
      fullPage: true,
    });
    // Viewing never wrote a version.
    expect((await schemaState(schemaId)).draft_version_id).toBe(versionId);
  });

test("cycle, simulator, broken connector, publish and rollback", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const name = `E2E canvas flow ${unique()}`;
  const { schemaId, versionId: v1 } = await seedForm(name);
  const connectorName = `E2E hook ${unique()}`;
  const connectorId = await seedConnector(connectorName);
  await page.goto(`/app/flows?site=${siteA}&schema=${schemaId}`);

  // Cycle: the condition reads its own field.
  await node(page, /^Koşul: “Details” alanını göster/).click();
  const answerOf = page.getByLabel("Yanıt alınacak alan");
  await answerOf.selectOption("details");
  await expect(
    page.getByRole("list", { name: "Doğrulama sorunları" }).getByText(/^Döngü/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Taslağı kaydet" }),
  ).toBeDisabled();
  await answerOf.selectOption("interest");
  await page.getByLabel("Değer").selectOption("demo");
  await expect(page.getByText("Sorun yok: döngü, çıkmaz")).toBeVisible();

  // Keyboard: Alt + arrow moves the focused node and announces it.
  const email = node(page, "Alan: Work email");
  await email.focus();
  await page.keyboard.press("Alt+ArrowRight");
  await expect(page.getByText(/^\d+, \d+ konumuna taşındı$/)).toBeAttached();

  // Simulator: pricing hides the details field; nothing is sent.
  await page.getByLabel("Örnek: Work email").fill("ada@example.test");
  await page.getByLabel("Örnek: Interest").selectOption("pricing");
  await page.getByRole("button", { name: "Simülasyonu çalıştır" }).click();
  const trace = page.getByRole("list", { name: "Simülasyon adımları" });
  await expect(
    trace.getByText(/“Details” alanını göster · Gizlendi/),
  ).toBeVisible();
  await expect(
    page.getByText("Ziyaretçi tamamlama adımına ulaşıyor."),
  ).toBeVisible();

  // Tool node bound to a healthy connector, saved as a new draft version.
  await page.getByLabel("Düğüm türü").selectOption("tool");
  await page.getByLabel("Hedef").selectOption({ label: connectorName });
  await page.getByLabel("Şu adımdan sonra").selectOption("needs_step");
  await page.getByRole("button", { name: "Düğüm ekle" }).click();
  await expect(node(page, `Araç: ${connectorName}`)).toBeVisible();
  await expect(
    page
      .getByRole("list", { name: "Değişiklikler" })
      .getByText("bindings.tool_1"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Taslağı kaydet" }).click();
  await expect(
    page.getByText("Taslak yeni bir form sürümü olarak kaydedildi."),
  ).toBeVisible();
  const v2 = (await schemaState(schemaId)).draft_version_id!;
  expect(v2).not.toBe(v1);
  const overlay = await localDatabase()
    .from("flow_canvas_overlays")
    .select("layout")
    .eq("version_id", v2)
    .single();
  expect(JSON.stringify(overlay.data?.layout)).toContain(connectorId);

  // Broken connector: disabled after the draft, publish is refused.
  await localDatabase()
    .from("connector_configs")
    .update({ enabled: false })
    .eq("id", connectorId);
  await page.reload();
  await expect(
    page
      .getByRole("list", { name: "Doğrulama sorunları" })
      .getByText(/^Bağlantı sorunu/),
  ).toBeVisible();
  await page.getByRole("button", { name: /^v2 sürümünü yayınla$/ }).click();
  await expect(
    page.getByRole("alert").filter({
      hasText: "Bir araç düğümü eksik, devre dışı",
    }),
  ).toBeVisible();
  expect((await schemaState(schemaId)).published_version_id).toBeNull();

  await localDatabase()
    .from("connector_configs")
    .update({ enabled: true })
    .eq("id", connectorId);
  await page.reload();
  await page.getByRole("button", { name: /^v2 sürümünü yayınla$/ }).click();
  await expect(
    page.getByText("Yayınlandı. Yeni oturumlar bu sürümü kullanacak"),
  ).toBeVisible();
  expect((await schemaState(schemaId)).published_version_id).toBe(v2);

  // Rollback to v1 restores the earlier definition; v2 stays in history.
  await page.getByRole("button", { name: "v1 sürümüne dön" }).click();
  await expect(page.getByText("Geri alındı.")).toBeVisible();
  expect((await schemaState(schemaId)).published_version_id).toBe(v1);
  await expect(
    page.getByRole("button", { name: "v2 sürümüne dön" }),
  ).toBeVisible();
  await localDatabase()
    .from("connector_configs")
    .delete()
    .eq("id", connectorId);
});

test("templates are scanned, reviewed by an outsider, cloned without tenant data and updated", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const tag = unique();
  const db = localDatabase();
  const { schemaId } = await seedForm(`E2E market ${tag}`);
  const secret = await seedForm(
    `E2E secret ${tag}`,
    "Key sk_live_abcdefghijkl123",
  );

  // A secret in a label blocks the template, even before any review.
  await page.goto(`/app/flows?site=${siteA}&schema=${secret.schemaId}`);
  await expect(
    page.getByText("Tarama tarafından engellenmesi bekleniyor."),
  ).toBeVisible();
  await page.getByLabel("Şablon adı").fill(`Secret ${tag}`);
  await page.getByRole("button", { name: "Şablon sürümünü gönder" }).click();
  const secretCard = page.getByRole("listitem", { name: `Secret ${tag}` });
  await expect(
    secretCard.getByText("Güvenlik taraması engelledi"),
  ).toBeVisible();
  await expect(
    secretCard.getByText(/API anahtarı, erişim belirteci veya parola/),
  ).toBeVisible();

  // A clean public template waits for a human review.
  await page.goto(`/app/flows?site=${siteA}&schema=${schemaId}`);
  await page.getByLabel("Şablon adı").fill(`Public ${tag}`);
  await page.getByLabel(/^Herkese açık pazar/).check();
  await page.getByLabel("İş ortağı adı (atıf)").fill("Partner Studio");
  await page
    .getByLabel("İş ortağı web sitesi (https)")
    .fill("https://partner.example/flows");
  await page.getByRole("button", { name: "Şablon sürümünü gönder" }).click();
  const ownCard = page.getByRole("listitem", { name: `Public ${tag}` });
  await expect(ownCard.getByText("Cael incelemesi bekleniyor")).toBeVisible();
  // The author is not a reviewer: no queue on this page.
  await expect(
    page.getByRole("heading", { name: "İnceleme kuyruğu" }),
  ).toHaveCount(0);
  await expectAccessible(page);
  await page.screenshot({
    path: "docs/evidence/P6.3/screenshots/marketplace-author-1440.png",
    fullPage: true,
  });

  const reviewerGrant = await db
    .from("marketplace_reviewers")
    .insert({ user_id: ownerBId });
  expect(reviewerGrant.error).toBeNull();
  try {
    // Tenant B owner reviews (outside the author organization) and approves.
    await page.context().clearCookies();
    await page.goto("/login");
    await signIn(page, "owner-b@example.test");
    await expect(page).toHaveURL(/\/app$/);
    await page.goto("/app/flows/marketplace");
    const review = page.getByRole("listitem", {
      name: `Public ${tag} v1 sürümünü incele`,
    });
    await expect(
      review.getByText("Contact: Work email, Interest"),
    ).toBeVisible();
    await review.getByLabel("İnceleme notu").fill("Labels and finish checked");
    await review.getByRole("button", { name: "Onayla ve listele" }).click();
    await expect(
      page.getByText("Onaylandı. Sürüm artık listeleniyor."),
    ).toBeVisible();

    // Tenant B clones it: a draft with no tenant A bindings.
    const listed = page.getByRole("listitem", { name: `Public ${tag}` });
    await expect(
      listed.getByRole("link", { name: "Partner Studio" }),
    ).toHaveAttribute("rel", /noopener/);
    await listed.getByLabel("Yeni form adı").fill(`Clone ${tag}`);
    await listed
      .getByRole("button", { name: "v1 sürümünü taslak olarak kopyala" })
      .click();
    await expect(
      page.getByText("Şablon bu siteye taslak form olarak kopyalandı"),
    ).toBeVisible();
    await expect(node(page, "Alan: Work email")).toBeVisible();
    const { data: clone } = await db
      .from("flow_template_clones")
      .select("id,schema_id,organization_id,template_version")
      .eq("organization_id", "b0000000-0000-4000-8000-000000000001")
      .order("created_at", { ascending: false })
      .limit(1)
      .single();
    const cloned = await db
      .from("conversion_schemas")
      .select("published_version_id,draft_version_id,organization_id")
      .eq("id", clone!.schema_id)
      .single();
    expect(cloned.data?.published_version_id).toBeNull();
    const cloneOverlay = await db
      .from("flow_canvas_overlays")
      .select("layout")
      .eq("version_id", cloned.data!.draft_version_id!)
      .single();
    expect(cloneOverlay.data?.layout).toMatchObject({ bindings: [] });
    expect(JSON.stringify(cloneOverlay.data?.layout)).not.toContain(tenantAId);

    // Author ships v2; it is listed only after review, then B sees the update.
    await page.context().clearCookies();
    await page.goto("/login");
    await signIn(page, "owner-a@example.test");
    await expect(page).toHaveURL(/\/app$/);
    await page.goto(`/app/flows?site=${siteA}&schema=${schemaId}`);
    const templateSelect = page.getByRole("combobox", {
      name: "Şablon",
      exact: true,
    });
    await expect(templateSelect).toBeVisible();
    await templateSelect.selectOption({
      label: `Public ${tag} için yeni sürüm (Herkese açık)`,
    });
    await page.getByRole("button", { name: "Şablon sürümünü gönder" }).click();
    await expect(ownCard.getByText("v2 ·")).toBeVisible();

    await page.context().clearCookies();
    await page.goto("/login");
    await signIn(page, "owner-b@example.test");
    await expect(page).toHaveURL(/\/app$/);
    await page.goto("/app/flows/marketplace");
    await expect(page.getByText("Güncelleme var")).toHaveCount(0);
    const review2 = page.getByRole("listitem", {
      name: `Public ${tag} v2 sürümünü incele`,
    });
    await review2.getByLabel("İnceleme notu").fill("Second version checked");
    await review2.getByRole("button", { name: "Onayla ve listele" }).click();
    await expect(page.getByText("Güncelleme var: v2")).toBeVisible();
    await expectAccessible(page);
    await page.screenshot({
      path: "docs/evidence/P6.3/screenshots/marketplace-update-1440.png",
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "v2 sürümünü taslak olarak uygula" })
      .click();
    await expect(
      page.getByText("Şablon güncellemesi taslak olarak kaydedildi."),
    ).toBeVisible();
    const after = await db
      .from("flow_template_clones")
      .select("template_version")
      .eq("id", clone!.id)
      .single();
    expect(after.data?.template_version).toBe(2);
  } finally {
    await db.from("marketplace_reviewers").delete().eq("user_id", ownerBId);
  }
});
