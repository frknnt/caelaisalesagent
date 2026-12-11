import { createHash, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";

import { createClient } from "@supabase/supabase-js";

import type { Database } from "../../../db/database.types";

import {
  expect,
  expectAccessible,
  localDatabase,
  ownerA,
  seedPassword,
  signIn,
  test,
} from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

const evidence = "docs/evidence/conversation-log";

// Same seeding as the qualification spec: a real widget session, a visitor
// message and lead context; opening the inbox scores it.
const siteId = "a0000000-0000-4000-8000-000000000101";
async function seedLead(complete: boolean, opening: string) {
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
    p_body: opening,
  });
  expect(posted.error).toBeNull();
  const conversationId = posted.data?.[0]?.conversation_id ?? "";
  const lead = await database.rpc("inbox_set_lead_context", {
    p_conversation_id: conversationId,
    p_context: complete
      ? {
          intent: "Replace manual quoting",
          budget: "50k-100k TRY",
          timeline: "This quarter",
          authority: "Decision maker",
          engagement: "Completed fit result",
          objections: ["Security review"],
          source: "pricing-page",
        }
      : {},
  });
  expect(lead.error).toBeNull();
  if (complete) {
    const { data: storedMessage, error: messageError } = await database
      .from("messages")
      .select("created_at")
      .eq("id", posted.data?.[0]?.message_id ?? "")
      .single();
    expect(messageError).toBeNull();
    const summary = await database.rpc("widget_update_summary", {
      p_conversation_id: conversationId,
      p_summary: "AI summary claims a guaranteed close; context only.",
      p_through: storedMessage?.created_at ?? "",
    });
    expect(summary.error).toBeNull();
  }
  return conversationId;
}

const overflows = (page: import("@playwright/test").Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );

test.describe.serial("chat logs and leads", () => {
  const opening = `Teklif akışı lazım ${randomUUID().slice(0, 8)}`;
  let conversationId = "";

  test.beforeAll(async ({ browser }) => {
    conversationId = await seedLead(true, opening);
    const page = await browser.newPage({
      storageState: "tmp/e2e/owner-a.json",
    });
    await page.goto(`/app/inbox?conversation=${conversationId}`);
    await expect(page.getByText("100").first()).toBeVisible();
    await page.close();
  });

  test.afterAll(async () => {
    if (conversationId)
      await localDatabase()
        .from("conversations")
        .delete()
        .eq("id", conversationId);
  });

  for (const width of [375, 1440])
    test(`chat logs filter by tag at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/app/conversations?site=${siteId}&days=7`);
      await expect(
        page.getByRole("heading", { level: 1, name: "Sohbet kayıtları" }),
      ).toBeVisible();
      const row = page.getByRole("listitem").filter({ hasText: opening });
      await expect(row).toBeVisible();
      await expect(row.getByText("Nitelikli müşteri")).toBeVisible();
      expect(await overflows(page)).toBe(false);
      await expectAccessible(page);
      await mkdir(evidence, { recursive: true });
      await page.screenshot({
        path: `${evidence}/logs-${width}.png`,
        fullPage: true,
      });

      // Keyboard: choosing a tag reloads the list, no apply button.
      await page.getByLabel("Etiket").focus();
      await page.locator("form[data-ready]").waitFor();
      await page.getByLabel("Etiket").selectOption("negative");
      await expect(page).toHaveURL(/tag=negative/);
      await expect(
        page.getByRole("listitem").filter({ hasText: opening }),
      ).toHaveCount(0);
      await page.locator("form[data-ready]").waitFor();
      await page.getByLabel("Etiket").selectOption("qualified");
      await expect(page).toHaveURL(/tag=qualified/);
      await expect(
        page.getByRole("listitem").filter({ hasText: opening }),
      ).toBeVisible();
      await expect(
        page
          .getByRole("listitem")
          .filter({ hasText: opening })
          .getByRole("link", { name: "Sohbeti aç" }),
      ).toHaveAttribute(
        "href",
        `/app/inbox?conversation=${conversationId}&filter=all`,
      );
    });

  for (const width of [375, 1440])
    test(`leads filter by band and route at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/app/leads?site=${siteId}&days=7&band=qualified`);
      await expect(
        page.getByRole("heading", { level: 1, name: "Potansiyel müşteriler" }),
      ).toBeVisible();
      const row = page
        .getByRole("listitem")
        .filter({ has: page.locator(`a[href*="${conversationId}"]`) });
      await expect(row).toBeVisible();
      await expect(row.getByText("Puan 100/100")).toBeVisible();
      expect(await overflows(page)).toBe(false);
      await expectAccessible(page);
      await page.screenshot({
        path: `${evidence}/leads-${width}.png`,
        fullPage: true,
      });

      await page.getByRole("link", { name: "Gelişiyor" }).click();
      await expect(page).toHaveURL(/band=developing/);
      await expect(page.locator(`a[href*="${conversationId}"]`)).toHaveCount(0);
    });

  for (const width of [375, 1440])
    test(`chat log thread, details and search at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(
        `/app/conversations?site=${siteId}&days=7&c=${conversationId}`,
      );
      const card = page.getByRole("listitem").filter({ hasText: opening });
      await expect(card.getByText("AI", { exact: true })).toBeVisible();
      await expect(
        card.getByRole("link", { name: /Anonim ziyaretçi #/ }),
      ).toHaveAttribute("aria-current", "true");
      const messages = page.getByRole("group", { name: "Mesajlar" });
      await expect(messages).toContainText(opening);
      await expect(messages).toContainText("Ziyaretçi");
      const details = page.getByRole("complementary", { name: "Detaylar" });
      await expect(details).toContainText(conversationId);
      await expect(details.getByText("Toplanmadı")).toHaveCount(0);
      await expect(page.getByText(/henüz bağlı değil/)).toHaveCount(0);
      expect(await overflows(page)).toBe(false);
      await expectAccessible(page);
      await page.screenshot({
        path: `${evidence}/thread-${width}.png`,
        fullPage: true,
      });

      // Search matches message text literally; a miss shows no rows.
      await expect(page.getByRole("button", { name: "Uygula" })).toHaveCount(0);
      await expect(page.getByLabel("Derecelendirme")).toHaveCount(0);
      await page.getByLabel("Mesajları ara").fill(opening.slice(-8));
      await page.getByLabel("Mesajları ara").press("Enter");
      await expect(page).toHaveURL(/q=/);
      await expect(card).toBeVisible();
      await page.getByLabel("Mesajları ara").fill("%_yok_boyle_bir_mesaj");
      await page.getByLabel("Mesajları ara").press("Enter");
      await expect(page.getByText("Bu filtrelerle sohbet yok.")).toBeVisible();

      // The seeded conversation is unassigned: a member filter hides it.
      await page.goto(`/app/conversations?site=${siteId}&days=7`);
      await page.locator("form[data-ready]").waitFor();
      await page.getByLabel("Atanan kişi").selectOption("unassigned");
      await expect(page).toHaveURL(/assignee=unassigned/);
      await expect(card).toBeVisible();
      await page.locator("form[data-ready]").waitFor();
      await page
        .getByLabel("Atanan kişi")
        .selectOption("a1111111-1111-4111-8111-111111111111");
      await expect(page).toHaveURL(/assignee=a1111111/);
      await expect(card).toHaveCount(0);

      // Changing a date sends an exact range.
      await page.locator("form[data-ready]").waitFor();
      await page.getByLabel("Başlangıç tarihi").fill("2020-01-01");
      await expect(page).toHaveURL(/from=2020-01-01&to=/);
    });

  test("a viewer sees the lists without the inbox links", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    });
    const page = await context.newPage();
    await page.goto("/login");
    await signIn(page, "member-a@example.test");
    await expect(page).toHaveURL(/\/app$/);
    await page.goto(`/app/conversations?site=${siteId}&days=7`);
    await expect(
      page.getByRole("listitem").filter({ hasText: opening }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Sohbeti aç" })).toHaveCount(0);
    await context.close();
  });
});
