import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";

import { createClient } from "@supabase/supabase-js";
import type { Page } from "@playwright/test";

import type { Database } from "../../../db/database.types";
import { retentionWorkerTestToken } from "../../../scripts/e2e-environment.mjs";

import {
  expect,
  expectAccessible,
  localDatabase,
  ownerA,
  seedPassword,
  signIn,
  tenantAId,
  test,
} from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

const siteId = "a0000000-0000-4000-8000-000000000101";
const ownerAUserId = "a1111111-1111-4111-8111-111111111111";

/** One anonymous visitor who wrote their contact details into the chat. */
async function seedSubject(email: string, phone: string) {
  const browserClient = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const signedIn = await browserClient.auth.signInWithPassword({
    email: ownerA,
    password: seedPassword,
  });
  expect(signedIn.error).toBeNull();
  let { data: keys } = await browserClient
    .from("site_keys")
    .select("id")
    .eq("site_id", siteId)
    .eq("environment", "production")
    .is("revoked_at", null)
    .limit(1);
  if (!keys?.[0]) {
    const created = await browserClient.rpc("create_site_key", {
      p_site_id: siteId,
      p_environment: "production",
      p_expires_at: null as unknown as string,
    });
    expect(created.error).toBeNull();
    keys = created.data ? [{ id: created.data.id }] : [];
  }
  const database = localDatabase();
  const session = await database.rpc("create_widget_session", {
    p_site_key_id: keys?.[0]?.id ?? "",
    p_hostname: "tenant-a.example.test",
    p_origin: "https://tenant-a.example.test",
    p_bootstrap_id: randomUUID(),
    p_client_hash: createHash("sha256").update(randomUUID()).digest("hex"),
    p_ttl_seconds: 1800,
  });
  expect(session.error).toBeNull();
  const sessionId = session.data?.[0]?.session_id ?? "";
  const attached = await database.rpc("widget_attach_visitor", {
    p_widget_session_id: sessionId,
    p_secret_hash: null as unknown as string,
    p_new_secret_hash: createHash("sha256")
      .update(randomUUID())
      .digest("base64url"),
  });
  expect(attached.error).toBeNull();
  const posted = await database.rpc("widget_post_message", {
    p_widget_session_id: sessionId,
    p_client_message_id: randomUUID(),
    p_body: `Bana ${email} adresinden veya ${phone} numarasından ulaşın.`,
  });
  expect(posted.error).toBeNull();
  const conversationId = posted.data?.[0]?.conversation_id ?? "";
  const { data: conversation } = await database
    .from("conversations")
    .select("visitor_id")
    .eq("id", conversationId)
    .single();
  return { conversationId, visitorId: conversation?.visitor_id ?? "" };
}

function requestCard(page: Page, title: string, status: string) {
  return page
    .getByRole("article", { name: `${title} talebi` })
    .filter({ has: page.getByText(status, { exact: true }) })
    .first();
}

async function expectNoOverflow(page: Page) {
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    ),
  ).toBe(false);
}

async function expectNotLogged(...values: string[]) {
  const log = await readFile("test-results/server/harness.log", "utf8");
  for (const value of values) expect(log.includes(value)).toBe(false);
}

test("an empty workspace shows empty states at 375px and 1440px", async ({
  page,
  context,
}) => {
  const database = localDatabase();
  const organizationId = randomUUID();
  const suffix = organizationId.slice(0, 8);
  expect(
    (
      await database.from("organizations").insert({
        id: organizationId,
        name: "Privacy Empty Internal",
        public_name: "Privacy Empty",
        slug: `privacy-empty-${suffix}`,
      })
    ).error,
  ).toBeNull();
  expect(
    (
      await database.from("memberships").insert({
        organization_id: organizationId,
        user_id: ownerAUserId,
        role: "owner",
      })
    ).error,
  ).toBeNull();
  try {
    await context.addCookies([
      {
        name: "cael-active-organization",
        value: organizationId,
        url: test.info().project.use.baseURL ?? "",
      },
    ]);
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 1000 });
      await page.goto("/app/privacy");
      await expect(
        page.getByRole("heading", { name: "Gizlilik ve veri hakları" }),
      ).toBeVisible();
      await expect(
        page.getByText("Henüz ilgili kişi talebi yok."),
      ).toBeVisible();
      await expect(
        page.getByText("Henüz saklama çalışması yok."),
      ).toBeVisible();
      await expect(
        page.getByText("Henüz destek erişimi verilmedi."),
      ).toBeVisible();
      await expect(page.getByText("Henüz izin kaydı yok.")).toBeVisible();
      await expect(
        page.getByText(
          "Bir politika kaydedene kadar platform varsayılanları uygulanır.",
        ),
      ).toBeVisible();
      await expectAccessible(page);
      await expectNoOverflow(page);
      await mkdir("docs/evidence/P3.4/screenshots", { recursive: true });
      await page.screenshot({
        path: `docs/evidence/P3.4/screenshots/privacy-empty-${width}.png`,
        fullPage: true,
      });
    }
  } finally {
    await context.clearCookies({ name: "cael-active-organization" });
    // Organizations keep their audit trail (restrict FK); only the test
    // membership is removed so the owner returns to their single workspace.
    expect(
      (
        await database
          .from("memberships")
          .delete()
          .eq("organization_id", organizationId)
      ).error,
    ).toBeNull();
  }
});

test("an owner verifies and completes an erasure request with the keyboard", async ({
  page,
}) => {
  const suffix = randomUUID().slice(0, 8);
  const email = `erase-${suffix}@example.test`;
  const phone = `+90 532 ${Math.floor(1_000_000 + Math.random() * 8_999_999)}`;
  const subject = await seedSubject(email, phone);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/app/privacy");

  const form = page.getByRole("form", {
    name: "İlgili kişi talebi kaydet",
  });
  // Error state: a malformed contact is refused and nothing is stored.
  await form.getByLabel("Talep türü").selectOption("erasure");
  await form.getByLabel("E-posta veya telefon").fill("not-a-contact");
  await form.getByRole("button", { name: "Talebi kaydet" }).click();
  await expect(form.getByRole("alert")).toHaveText(
    "Geçerli bir e-posta adresi veya 7–15 haneli telefon numarası girin.",
  );

  // Loading state: the submit button reports progress while the action runs.
  await form.getByLabel("E-posta veya telefon").fill(email);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/app/privacy", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });
  await form.getByLabel("E-posta veya telefon").press("Enter");
  await expect(
    form.getByRole("button", { name: "Eşleştiriliyor..." }),
  ).toBeDisabled();
  release();
  await expect(form.getByRole("status")).toContainText("30 günlük süreyle");
  await page.unroute("**/app/privacy");

  await page.reload();
  const received = requestCard(page, "Silme", "Alındı");
  await expect(received).toContainText("1 eşleşen kayıt");
  const verify = received.getByRole("form", { name: "talep sahibini doğrula" });
  await verify.getByLabel("Doğrulama yöntemi").focus();
  await page.keyboard.press("Tab");
  await expect(
    verify.getByRole("button", { name: "Doğrulandı olarak işaretle" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  // The request moves on, so its badge is the lasting confirmation.
  await expect(requestCard(page, "Silme", "Doğrulandı")).toBeVisible();

  await page.reload();
  const verified = requestCard(page, "Silme", "Doğrulandı");
  const erase = verified.getByRole("form", {
    name: "talebin kişi verilerini sil",
  });
  // The browser blocks an empty confirmation; the server refuses a wrong one.
  await erase.getByRole("button", { name: "Kalıcı olarak sil" }).click();
  expect(
    await erase
      .getByLabel("Onaylamak için ERASE yazın")
      .evaluate((input: HTMLInputElement) => input.validity.valueMissing),
  ).toBe(true);
  await erase.getByLabel("Onaylamak için ERASE yazın").fill("erase");
  await erase.getByRole("button", { name: "Kalıcı olarak sil" }).click();
  await expect(erase.getByRole("alert")).toHaveText(
    "Kalıcı silmeyi onaylamak için ERASE yazın.",
  );
  await erase.getByLabel("Onaylamak için ERASE yazın").fill("ERASE");
  await erase.getByRole("button", { name: "Kalıcı olarak sil" }).click();
  const completed = requestCard(page, "Silme", "Tamamlandı");
  await expect(completed).toContainText("Konuşmalar");
  await expect(completed).toContainText("Ziyaretçi kimlikleri");
  await expectAccessible(page);
  await expectNoOverflow(page);
  await page.screenshot({
    path: "docs/evidence/P3.4/screenshots/privacy-erasure-375.png",
    fullPage: true,
  });

  const database = localDatabase();
  const [visitor, conversation, messages, request] = await Promise.all([
    database
      .from("visitor_identities")
      .select("id")
      .eq("id", subject.visitorId),
    database
      .from("conversations")
      .select("id")
      .eq("id", subject.conversationId),
    database
      .from("messages")
      .select("id")
      .eq("conversation_id", subject.conversationId),
    database
      .from("data_subject_requests")
      .select("status,contact_hash,result,subject_visitor_ids")
      .eq("organization_id", tenantAId)
      .contains("subject_visitor_ids", [subject.visitorId])
      .single(),
  ]);
  expect(visitor.data).toEqual([]);
  expect(conversation.data).toEqual([]);
  expect(messages.data).toEqual([]);
  expect(request.data?.status).toBe("completed");
  expect(request.data?.contact_hash).toMatch(/^[0-9a-f]{64}$/);
  expect(JSON.stringify(request.data)).not.toContain(email);
  const { data: audit } = await database
    .from("audit_events")
    .select("metadata")
    .eq("organization_id", tenantAId)
    .eq("action", "privacy.erasure_completed");
  expect(audit?.length).toBeGreaterThan(0);
  expect(JSON.stringify(audit)).not.toContain(email);
  await expectNotLogged(email, phone, phone.replaceAll(" ", ""));
});

test("an access request is exported and shared through a signed one-time link", async ({
  page,
  browser,
}) => {
  const suffix = randomUUID().slice(0, 8);
  const email = `export-${suffix}@example.test`;
  const subject = await seedSubject(email, "+90 555 000 0000");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/app/privacy");
  const form = page.getByRole("form", {
    name: "İlgili kişi talebi kaydet",
  });
  await form.getByLabel("Talep türü").selectOption("access_export");
  await form.getByLabel("E-posta veya telefon").fill(email);
  await form.getByRole("button", { name: "Talebi kaydet" }).click();
  await expect(form.getByRole("status")).toContainText("30 günlük süreyle");
  await page.reload();
  await requestCard(page, "Erişim ve dışa aktarma", "Alındı")
    .getByRole("button", { name: "Doğrulandı olarak işaretle" })
    .click();
  await expect(
    requestCard(page, "Erişim ve dışa aktarma", "Doğrulandı"),
  ).toBeVisible();
  await page.reload();

  const verified = requestCard(page, "Erişim ve dışa aktarma", "Doğrulandı");
  const downloadPromise = page.waitForEvent("download");
  await verified
    .getByRole("button", { name: "Dışa aktarımı indir (JSON)" })
    .click();
  const officerExport = JSON.parse(
    await readFile((await (await downloadPromise).path()) ?? "", "utf8"),
  );
  expect(officerExport.format).toBe("cael.subject-export.v1");
  expect(JSON.stringify(officerExport)).toContain(email);
  expect(JSON.stringify(officerExport)).not.toContain("secret_hash");
  expect(
    officerExport.conversations.map((item: { id: string }) => item.id),
  ).toContain(subject.conversationId);

  await page.reload();
  const completed = requestCard(page, "Erişim ve dışa aktarma", "Tamamlandı");
  const linkForm = completed.getByRole("form", {
    name: "için indirme bağlantısı oluştur",
  });
  await linkForm.getByLabel("Geçerlilik süresi (gün)").fill("8");
  await linkForm
    .getByRole("button", { name: "İmzalı bağlantı oluştur" })
    .click();
  expect(
    await linkForm
      .getByLabel("Geçerlilik süresi (gün)")
      .evaluate((input: HTMLInputElement) => input.validity.rangeOverflow),
  ).toBe(true);
  await expect(
    linkForm.getByLabel("Tek kullanımlık indirme bağlantısı"),
  ).toHaveCount(0);
  await linkForm.getByLabel("Geçerlilik süresi (gün)").fill("7");
  await linkForm
    .getByRole("button", { name: "İmzalı bağlantı oluştur" })
    .click();
  const link = await linkForm
    .getByLabel("Tek kullanımlık indirme bağlantısı")
    .inputValue();
  expect(link).toMatch(/\/privacy-export#[A-Za-z0-9_-]{43}$/);
  const token = link.split("#")[1] ?? "";
  await expectAccessible(page);
  await expectNoOverflow(page);
  await page.screenshot({
    path: "docs/evidence/P3.4/screenshots/privacy-export-1440.png",
    fullPage: true,
    // Evidence must not carry a usable download token.
    mask: [linkForm.getByLabel("Tek kullanımlık indirme bağlantısı")],
  });

  // The requester has no Cael account: a clean browser context.
  const requester = await browser.newContext();
  const visitorPage = await requester.newPage();
  await visitorPage.setViewportSize({ width: 375, height: 812 });
  await visitorPage.goto(link);
  await expect(
    visitorPage.getByRole("heading", { name: "Kişisel verilerinizi indirin" }),
  ).toBeVisible();
  await expectAccessible(visitorPage);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await visitorPage.reload();
    const download = visitorPage.waitForEvent("download");
    await visitorPage.getByRole("button", { name: "Verilerimi indir" }).click();
    const file = JSON.parse(
      await readFile((await (await download).path()) ?? "", "utf8"),
    );
    expect(file.format).toBe("cael.subject-export.v1");
    await expect(visitorPage.getByRole("status")).toHaveText(
      "Dosyanız indirildi. Bilgisayarınızda güvenli bir yerde saklayın.",
    );
  }
  await visitorPage.reload();
  await visitorPage.getByRole("button", { name: "Verilerimi indir" }).click();
  await expect(visitorPage.getByRole("status")).toContainText(
    "indirme sınırına ulaşmış",
  );
  await visitorPage.goto(new URL("/privacy-export", link).toString());
  await expect(visitorPage.getByRole("status")).toContainText(
    "Bu bağlantı eksik",
  );
  await requester.close();

  // Not even the service role can read a token hash back.
  const hidden = await localDatabase()
    .from("data_subject_export_links")
    .select("token_hash")
    .limit(1);
  expect(hidden.error?.code).toBe("42501");
  const { data: links } = await localDatabase()
    .from("data_subject_export_links")
    .select("download_count,max_downloads")
    .eq("organization_id", tenantAId)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  expect(links).toEqual({ download_count: 3, max_downloads: 3 });
  await page.reload();
  await page
    .getByRole("form", { name: "indirme bağlantısını iptal et" })
    .first()
    .getByRole("button", { name: "İptal et" })
    .click();
  await expect(
    page.getByText("İptal edildi · 3/3 indirme").first(),
  ).toBeVisible();
  await expectNotLogged(email, token);
});

test("the export API refuses unknown and malformed tokens", async ({
  request,
}) => {
  for (const token of ["", "short", "a".repeat(43)]) {
    const response = await request.post("/api/privacy/v1/export", {
      data: { token },
    });
    expect(response.status()).toBe(404);
  }
});

test("the retention job needs its worker token and is idempotent per day", async ({
  request,
}) => {
  expect((await request.post("/api/internal/privacy/retention")).status()).toBe(
    404,
  );
  const headers = { authorization: `Bearer ${retentionWorkerTestToken}` };
  const first = await request.post("/api/internal/privacy/retention", {
    headers,
  });
  expect(first.status()).toBe(200);
  const firstBody = await first.json();
  expect(firstBody.runKey).toMatch(/^daily:\d{4}-\d{2}-\d{2}$/);
  const second = await (
    await request.post("/api/internal/privacy/retention", { headers })
  ).json();
  expect(second.organizations).toBe(firstBody.organizations);
  expect(second.replayed).toBe(second.organizations);
  await expectNotLogged(retentionWorkerTestToken);
});

test.describe("a viewer", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("cannot open privacy controls", async ({ page }) => {
    await page.goto("/app/privacy");
    await signIn(page, "member-a@example.test");
    await expect(
      page.getByRole("heading", { name: "Sahip veya yönetici rolü gerekli" }),
    ).toBeVisible();
    await expect(page.getByText("Talep kaydet")).toHaveCount(0);
  });
});

for (const width of [375, 1440])
  test(`public KVKK and AI disclosure drafts are accessible at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 1000 });
    for (const [path, heading] of [
      ["/kvkk", "Kişisel verilerin işlenmesine ilişkin aydınlatma metni"],
      ["/ai-disclosure", "Bir yapay zeka asistanıyla konuşuyorsunuz"],
    ] as const) {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { level: 1, name: heading }),
      ).toBeVisible();
      await expect(
        page.getByRole("note", { name: "Taslak uyarısı" }),
      ).toContainText("Avukat kontrolü bekleyen taslak");
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        "content",
        /noindex/,
      );
      await expectAccessible(page);
      await expectNoOverflow(page);
      await page.screenshot({
        path: `docs/evidence/P3.4/screenshots${path}-${width}.png`,
        fullPage: true,
      });
    }
  });
