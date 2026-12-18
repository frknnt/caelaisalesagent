import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";

import type { Browser, Page } from "@playwright/test";

import {
  expect,
  expectAccessible,
  localDatabase,
  signIn,
  tenantAId,
  test,
} from "../support";

const tenantBId = "b0000000-0000-4000-8000-000000000001";
const metrics = [
  "agent",
  "site",
  "message",
  "ingestion",
  "storage",
  "seat",
  "connector",
  "llm_cost_micros",
];

const lockedPages = [
  { path: "/app/live-chat", heading: "Canlı sohbet planınızda yok" },
  { path: "/app/memory", heading: "Özetler ve hafıza planınızda yok" },
  { path: "/app/analytics", heading: "Analiz planınızda yok" },
];

/**
 * Moves one tenant onto a hidden test plan with every package flag off for
 * the length of one test, then back. Workers run one at a time.
 */
async function withLockedPlan(
  organizationId: string,
  run: () => Promise<void>,
) {
  const db = localDatabase();
  const planId = `e2e_flags_${randomUUID().replaceAll("-", "").slice(0, 10)}`;
  const { data: before, error: readError } = await db
    .from("billing_subscriptions")
    .select("plan_id")
    .eq("organization_id", organizationId)
    .single();
  expect(readError).toBeNull();
  expect(
    (
      await db.from("billing_plans").insert({
        id: planId,
        name: "E2E flags off",
        feature_live_chat: false,
        feature_memory: false,
        feature_insights: false,
      })
    ).error,
  ).toBeNull();
  expect(
    (
      await db.from("plan_entitlements").insert(
        metrics.map((metric) => ({
          plan_id: planId,
          metric,
          soft_limit: null,
          hard_limit: null,
          grace_amount: 0,
        })),
      )
    ).error,
  ).toBeNull();
  expect(
    (
      await db
        .from("billing_subscriptions")
        .update({ plan_id: planId })
        .eq("organization_id", organizationId)
    ).error,
  ).toBeNull();
  try {
    await run();
  } finally {
    await db
      .from("billing_subscriptions")
      .update({ plan_id: before!.plan_id })
      .eq("organization_id", organizationId);
  }
}

async function signedIn(browser: Browser, email: string, width: number) {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport: { width, height: width === 375 ? 812 : 1000 },
  });
  const page = await context.newPage();
  await page.goto("/login");
  await signIn(page, email);
  await expect(page).toHaveURL(/\/app/);
  return { context, page };
}

const noHorizontalScroll = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  );

for (const width of [375, 1440]) {
  test(`locked plan shows upgrade to the owner and the API refuses at ${width}px`, async ({
    browser,
  }) => {
    await withLockedPlan(tenantBId, async () => {
      const { context, page } = await signedIn(
        browser,
        "owner-b@example.test",
        width,
      );
      try {
        for (const locked of lockedPages) {
          await page.goto(locked.path);
          await expect(
            page.getByRole("heading", { name: locked.heading }),
          ).toBeVisible();
          await expect(
            page.getByRole("link", { name: "Planı yükselt" }),
          ).toHaveAttribute("href", "/app/plans");
          expect(await noHorizontalScroll(page)).toBe(true);
        }
        await expectAccessible(page);
        await mkdir("docs/evidence/plan-flags", { recursive: true });
        await page.screenshot({
          path: `docs/evidence/plan-flags/locked-owner-${width}.png`,
          fullPage: true,
        });
        const csv = await page.request.get("/app/analytics/export");
        expect(csv.status()).toBe(403);
        expect(await csv.json()).toEqual({
          error: "plan_feature_locked",
          feature: "insights",
        });
      } finally {
        await context.close();
      }
    });
  });
}

test("a viewer on a locked plan is told who can upgrade", async ({
  browser,
}) => {
  await withLockedPlan(tenantAId, async () => {
    const { context, page } = await signedIn(
      browser,
      "member-a@example.test",
      375,
    );
    try {
      await page.goto("/app/memory");
      await expect(
        page.getByRole("heading", { name: "Özetler ve hafıza planınızda yok" }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Planı yükselt" }),
      ).toHaveCount(0);
      await expect(
        page.getByText("Planı yükseltmek için hesap sahibine"),
      ).toBeVisible();
    } finally {
      await context.close();
    }
  });
});

for (const width of [375, 1440]) {
  test(`open plan keeps the pages working at ${width}px`, async ({
    browser,
  }) => {
    const { context, page } = await signedIn(
      browser,
      "owner-a@example.test",
      width,
    );
    try {
      await page.goto("/app/live-chat");
      await expect(
        page.getByRole("button", { name: "Canlı sohbeti kaydet" }),
      ).toBeVisible();
      await page.goto("/app/memory");
      await expect(page.getByText("Kayıtlı özet")).toBeVisible();
      await page.goto("/app/analytics");
      await expect(
        page.getByRole("heading", { name: "Müşteri yolculuğu raporu" }),
      ).toBeVisible();
      await expect(page.locator("[data-plan-feature-locked]")).toHaveCount(0);
      expect(await noHorizontalScroll(page)).toBe(true);
      await mkdir("docs/evidence/plan-flags", { recursive: true });
      await page.screenshot({
        path: `docs/evidence/plan-flags/open-owner-${width}.png`,
        fullPage: true,
      });
      const csv = await page.request.get("/app/analytics/export");
      expect(csv.status()).toBe(200);
    } finally {
      await context.close();
    }
  });
}
