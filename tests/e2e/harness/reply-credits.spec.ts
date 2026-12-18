import { mkdir } from "node:fs/promises";

import { serverUrl } from "../../../scripts/e2e-environment.mjs";
import { expectAccessible, localDatabase } from "../support";
import { expect, frame, hostPage, launcher } from "../widget/widget-support";
import { test } from "./delivery-source";

// F08: reply credits. The LLM is the demo adapter (demo-1, 1 credit per
// reply): no network, no cost. Tenant A gets a temporary credits override,
// revoked after each test, so its plan and prices are never changed.
const app = serverUrl("harness");
const tenantA = "a0000000-0000-4000-8000-000000000001";

test.use({ storageState: "tmp/e2e/owner-a.json" });

async function creditsUsed() {
  const { data, error } = await localDatabase().rpc("billing_usage_overview", {
    p_organization_id: tenantA,
  });
  expect(error).toBeNull();
  return Number(data?.find((row) => row.metric === "credits")?.used ?? 0);
}

async function limitCredits(hardLimit: number) {
  const { error } = await localDatabase().rpc("set_entitlement_override", {
    p_organization_id: tenantA,
    p_metric: "credits",
    p_soft_limit: hardLimit,
    p_hard_limit: hardLimit,
    p_grace_amount: 0,
    p_reason_code: "E2E_F08_CREDITS",
  });
  expect(error).toBeNull();
}

// Also acknowledges the credit alerts the test raised, so the shared billing
// page keeps showing no open alert for tenant A.
async function revokeCreditLimit() {
  const { error: alertError } = await localDatabase()
    .from("usage_alerts")
    .update({ acknowledged_at: new Date().toISOString() })
    .eq("organization_id", tenantA)
    .eq("metric", "credits")
    .is("acknowledged_at", null);
  expect(alertError).toBeNull();
  const { error } = await localDatabase()
    .from("entitlement_overrides")
    .update({ revoked_at: new Date().toISOString() })
    .eq("organization_id", tenantA)
    .eq("metric", "credits")
    .is("revoked_at", null);
  expect(error).toBeNull();
}

test.afterEach(revokeCreditLimit);

test("a reply consumes a credit and the next one hands off without a model call", async ({
  page,
  keys,
  deliverySource,
}) => {
  test.setTimeout(60_000);
  const db = localDatabase();
  // Other widget tests can charge the same tenant seconds before this turn.
  const last = await db
    .from("usage_ledger")
    .select("id")
    .eq("organization_id", tenantA)
    .eq("metric", "credits")
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  expect(last.error).toBeNull();
  const before = await creditsUsed();
  await limitCredits(before + 1);

  await page.goto(hostPage("shop-a", { key: keys.a, app }));
  await launcher(page).click();
  const chat = frame(page);
  await expect(chat.locator("#state")).toHaveAttribute("data-state", "ready");
  const input = chat.getByRole("textbox", { name: "Mesajınız" });
  const replies = chat.locator("#log .msg.assistant");

  expect(deliverySource).toBeTruthy();
  await input.fill("Teslimat süresi ne kadar?");
  await input.press("Enter");
  await expect(replies).toHaveCount(1);
  await expect(replies.first()).not.toHaveAttribute("aria-busy", "true", {
    timeout: 15_000,
  });
  await expect(replies.first()).toContainText("Teslimat süresi 2 iş günüdür");
  await expect.poll(creditsUsed).toBe(before + 1);

  await input.fill("Fiyatınız nedir?");
  await input.press("Enter");
  await expect(replies).toHaveCount(2);
  await expect(replies.last()).toContainText("temsilci", { timeout: 15_000 });
  expect(await creditsUsed()).toBe(before + 1);

  const replyId = await replies.first().getAttribute("data-id");
  expect(replyId).toBeTruthy();
  const reply = await db
    .from("messages")
    .select("conversation_id")
    .eq("organization_id", tenantA)
    .eq("id", replyId!)
    .single();
  expect(reply.error).toBeNull();
  const { data: conversation } = await db
    .from("conversations")
    .select("handoff_state")
    .eq("organization_id", tenantA)
    .eq("id", reply.data!.conversation_id)
    .single();
  expect(conversation?.handoff_state).toBe("human");
  const { data: charges, error } = await db
    .from("usage_ledger")
    .select("quantity, source, source_id, idempotency_key")
    .eq("organization_id", tenantA)
    .eq("metric", "credits")
    .gt("id", last.data?.id ?? 0);
  expect(error).toBeNull();
  expect(charges).toEqual([
    {
      quantity: 1,
      source: "reply",
      source_id: replyId,
      idempotency_key: `credits:reply:${replyId}`,
    },
  ]);
});

for (const width of [375, 1440])
  test(`billing shows remaining credits at ${width}px`, async ({ page }) => {
    const used = await creditsUsed();
    await limitCredits(used + 1_500);
    await page.setViewportSize({ width, height: width === 375 ? 812 : 1000 });
    await page.goto(`${app}/app/billing`);
    const usage = page.getByRole("region", { name: "Kullanım" });
    await expect(usage.getByText("Kredi (bu dönem)")).toBeVisible();
    await expect(usage.getByText("Kalan 1.500 kredi")).toBeVisible();
    await expect(
      usage.getByRole("meter", { name: "Kredi (bu dönem)" }),
    ).toHaveAttribute("aria-valuemax", String(used + 1_500));
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      ),
    ).toBe(false);
    await expectAccessible(page);
    await mkdir("docs/evidence/F08", { recursive: true });
    await page.screenshot({
      path: `docs/evidence/F08/billing-credits-${width}.png`,
      fullPage: true,
    });
  });
