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

const organizationId = "a0000000-0000-4000-8000-000000000001";
const siteId = "a0000000-0000-4000-8000-000000000101";
let conversationId = "";
const drafts = [
  "Demo talebinizi ekibe iletiyorum.",
  "Fiyat 100 TL ve kesindir.",
  "Desteksiz bir garanti verebilirim.",
] as const;
// Mode of tenant A's agent before this file. The suite shares one database
// and later files (widget conversation, chat forms) need the agent to answer
// visitors, so the shadow mode set here must not outlive this file.
let previousMode: string | null = null;

test.beforeAll(async () => {
  const database = localDatabase();
  const before = await database
    .from("agents")
    .select("operation_mode")
    .eq("organization_id", organizationId)
    .eq("site_id", siteId)
    .maybeSingle();
  expect(before.error).toBeNull();
  previousMode = before.data?.operation_mode ?? null;
  const agent = await database
    .from("agents")
    .upsert(
      {
        // Let Postgres assign an ID on insert. Existing versions reference
        // the current agent ID, which must not change on conflict.
        organization_id: organizationId,
        site_id: siteId,
        operation_mode: "shadow",
      },
      { onConflict: "organization_id,site_id" },
    )
    .select("id")
    .single();
  expect(agent.error).toBeNull();

  let { data: keys } = await database
    .from("site_keys")
    .select("id")
    .eq("site_id", siteId)
    .eq("environment", "production")
    .is("revoked_at", null)
    .limit(1);
  if (!keys?.[0]) {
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
    const created = await browserClient.rpc("create_site_key", {
      p_site_id: siteId,
      p_environment: "production",
      p_expires_at: null as unknown as string,
    });
    expect(created.error).toBeNull();
    keys = created.data ? [{ id: created.data.id }] : [];
  }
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

  for (const [index, draft] of drafts.entries()) {
    const posted = await database.rpc("widget_post_message", {
      p_widget_session_id: sessionId,
      p_client_message_id: randomUUID(),
      p_body: `P4.1 pilot sorusu ${index + 1}`,
    });
    expect(posted.error).toBeNull();
    const row = posted.data?.[0];
    conversationId = row?.conversation_id ?? conversationId;
    const staged = await database.rpc("stage_shadow_review", {
      p_reply_message_id: row?.reply_id ?? "",
      p_draft_body: draft,
      p_citations: [],
      p_prompt_version: "p4-1-e2e",
      p_tool_proposals:
        index === 0
          ? [
              {
                tool: "notify_sales",
                idempotencyKey: `p4-e2e-${index}`,
                arguments: { route: "human" },
              },
            ]
          : [],
    });
    expect(staged.error).toBeNull();
  }
  expect(conversationId).toBeTruthy();
});

test.afterAll(async () => {
  // No row before: the column default is the mode the agent had.
  const restored = await localDatabase()
    .from("agents")
    .update({ operation_mode: previousMode ?? "automatic" })
    .eq("organization_id", organizationId)
    .eq("site_id", siteId);
  expect(restored.error).toBeNull();
});

test("human sends, edits or rejects shadow drafts with durable evidence", async ({
  page,
}) => {
  await page.goto(`/app/inbox?conversation=${conversationId}`);
  await expect(
    page.getByRole("heading", {
      name: "İnsan incelemesi bekleyen gölge taslaklar",
    }),
  ).toBeVisible();
  await expect(
    page.getByText("1 araç önerisi · yalnızca deneme modu"),
  ).toBeVisible();

  const unchanged = page.getByRole("article").filter({ hasText: drafts[0] });
  await unchanged.getByRole("button", { name: "Değiştirmeden gönder" }).focus();
  await expect(
    unchanged.getByRole("button", { name: "Değiştirmeden gönder" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Taslak değişmeden gönderildi.")).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Mesajlar" }).getByText(drafts[0]),
  ).toBeVisible();

  const edited = page.getByRole("article").filter({ hasText: drafts[1] });
  await edited.getByText("Göndermeden önce düzenle", { exact: true }).click();
  await edited
    .getByLabel("Göndermeden önce düzenle")
    .fill("Fiyat ve indirim temsilci tarafindan teyit edilecek.");
  await edited.getByLabel("Düzenleme nedeni").selectOption("corrected");
  await edited.getByRole("button", { name: "Düzenle ve gönder" }).click();
  await expect(page.getByText("Taslak düzenlenip gönderildi.")).toBeVisible();
  await expect(
    page.getByText("Fiyat ve indirim temsilci tarafindan teyit edilecek."),
  ).toBeVisible();

  const rejected = page.getByRole("article").filter({ hasText: drafts[2] });
  await rejected.getByLabel("Ret nedeni").selectOption("unsupported");
  await rejected.getByRole("button", { name: "Taslağı reddet" }).click();
  await expect(page.getByText("Taslak reddedildi.")).toBeVisible();
  await expect(
    page.getByText("İnceleme bekleyen gölge taslak yok."),
  ).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Mesajlar" }).getByText(drafts[2]),
  ).toHaveCount(0);

  const { data: reviews, error } = await localDatabase()
    .from("shadow_reviews")
    .select("status,final_body,edit_diff,decision_reason")
    .eq("conversation_id", conversationId)
    .order("created_at");
  expect(error).toBeNull();
  expect(reviews?.map((review) => review.status)).toEqual([
    "sent",
    "edited",
    "rejected",
  ]);
  expect(reviews?.[1]?.edit_diff).toMatchObject({
    removed: "100 TL ve kesindir",
    added: "ve indirim temsilci tarafindan teyit edilecek",
  });
  expect(reviews?.[2]).toMatchObject({
    final_body: null,
    decision_reason: "unsupported",
  });
});

test("automatic mode is rejected on the server without a passing release gate", async ({
  page,
}) => {
  await page.goto(`/app/deploy?site=${siteId}`);
  await expect(page.getByText(/Yayın kapısı: rapor yok/)).toBeVisible();
  await page.getByLabel("Teslim modu").selectOption("automatic");
  await page
    .getByLabel("Değişiklik nedeni")
    .selectOption("approved_automation");
  await page.getByRole("button", { name: "Modu güncelle" }).click();
  await expect(page.locator('p[role="alert"]')).toContainText(
    "Otomatik mod için yayın kapısı henüz geçilmedi.",
  );
  const { data: agent } = await localDatabase()
    .from("agents")
    .select("operation_mode")
    .eq("site_id", siteId)
    .single();
  expect(agent?.operation_mode).not.toBe("automatic");
});

test("mode and review UI cover mobile, desktop, empty and error states", async ({
  page,
}) => {
  await mkdir("docs/evidence/P4.1/screenshots", { recursive: true });
  await page.goto(`/app/deploy?site=${siteId}`);
  await expect(page.getByText(/pilot kapısı açık kalır/)).toBeVisible();
  await page.getByLabel("Teslim modu").selectOption("off");
  await page.getByLabel("Değişiklik nedeni").selectOption("pause");
  await page.getByRole("button", { name: "Modu güncelle" }).click();
  await expect(
    page.getByText("Çalışma modu güncellendi ve denetim kaydına işlendi."),
  ).toBeVisible();
  await page.getByLabel("Teslim modu").selectOption("shadow");
  await page.getByLabel("Değişiklik nedeni").selectOption("pilot_start");
  await page.getByRole("button", { name: "Modu güncelle" }).click();

  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/app/inbox?conversation=${conversationId}`);
    await expect(
      page.getByText("İnceleme bekleyen gölge taslak yok."),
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
      path: `docs/evidence/P4.1/screenshots/shadow-review-empty-${width}.png`,
      fullPage: true,
    });
  }

  await page.goto(
    `/app/inbox?conversation=${conversationId}&error=REVIEW_CONFLICT`,
  );
  await expect(page.locator('p[role="alert"]')).toContainText(
    "Yeniden denemeden önce sayfayı yenileyin",
  );
  await expectAccessible(page);
});
