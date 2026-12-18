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
  test,
} from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

const siteId = "a0000000-0000-4000-8000-000000000101";
async function seedLead(complete: boolean) {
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
    p_body: complete ? "We need a quoting workflow this quarter." : "Hello",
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

test("sales sees evidence-backed score and records one allowed next action", async ({
  page,
}) => {
  const conversationId = await seedLead(true);
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto(`/app/inbox?conversation=${conversationId}`);
  await expect(
    page.getByRole("heading", { name: "En iyi sonraki aksiyon" }),
  ).toBeVisible();
  await expect(page.getByText("100").first()).toBeVisible();
  const recommendation = page.locator("dt").filter({ hasText: /^Önerilen$/ });
  await expect(recommendation).toBeVisible();
  await expect(recommendation.locator("+ dd")).toHaveText("İnsan takibi");
  await expect(page.getByText("AI özeti — yalnızca bağlam")).toBeVisible();
  await expect(
    page.getByText("Bu metin puanlama kanıtı değildir."),
  ).toBeVisible();
  await page.getByText(/Nedenler ve kanıtlar/).click();
  await expect(page.getByText("QUAL_BUDGET_CAPTURED")).toBeVisible();
  await expect(page.getByText("confirmed", { exact: true })).toHaveCount(0);
  await page.getByText(/Nedenler ve kanıtlar/).focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Önerilen · İnsan takibi" }),
  ).toBeFocused();
  await expectAccessible(page);

  await page.getByRole("button", { name: "Önerilen · İnsan takibi" }).click();
  await expect(
    page.getByText("İnsan takibi yönlendirmesi kaydedildi."),
  ).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "Kaydedilen yönlendirme" }),
  ).toContainText("İnsan takibi");
  const database = localDatabase();
  const { data: qualifications } = await database
    .from("lead_qualifications")
    .select("id, score, evidence, narrative_summary")
    .eq("conversation_id", conversationId);
  expect(qualifications).toHaveLength(1);
  expect(qualifications?.[0]?.score).toBe(100);
  expect(JSON.stringify(qualifications?.[0]?.evidence)).not.toContain(
    "guaranteed close",
  );
  const qualificationId = qualifications?.[0]?.id ?? "";
  const { count } = await database
    .from("lead_route_decisions")
    .select("id", { count: "exact", head: true })
    .eq("qualification_id", qualificationId);
  expect(count).toBe(1);

  await mkdir("docs/evidence/P2.6/screenshots", { recursive: true });
  await page.screenshot({
    path: "docs/evidence/P2.6/screenshots/lead-dossier-375.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.reload();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await expectAccessible(page);
  await page.screenshot({
    path: "docs/evidence/P2.6/screenshots/lead-dossier-1440.png",
    fullPage: true,
  });
});

test("missing criteria and safe route error remain explicit", async ({
  page,
}) => {
  const conversationId = await seedLead(false);
  await page.goto(`/app/inbox?conversation=${conversationId}`);
  await page.getByText(/Nedenler ve kanıtlar/).click();
  await expect(page.getByText("QUAL_NEED_MISSING")).toBeVisible();
  await expect(
    page.getByText("Nitelendirme kanıtı yakalanmadı."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Önerilen · Self servis gönder" }),
  ).toBeVisible();
  await page.goto(
    `/app/inbox?conversation=${conversationId}&error=ROUTE_NOT_ALLOWED`,
  );
  await expect(page.locator('p[role="alert"]')).toContainText(
    "Bu yönlendirmeye izin verilmiyor.",
  );
  await expectAccessible(page);
});
