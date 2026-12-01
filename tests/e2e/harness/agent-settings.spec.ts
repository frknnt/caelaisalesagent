import { mkdir } from "node:fs/promises";

import {
  expect,
  expectAccessible,
  localDatabase,
  signIn,
  test,
} from "../support";

test.use({ storageState: "tmp/e2e/owner-a.json" });

async function count(
  table: "conversations" | "messages" | "audit_events" | "llm_call_metrics",
) {
  const { count: value, error } = await localDatabase()
    .from(table)
    .select("*", { count: "exact", head: true });
  expect(error).toBeNull();
  return value ?? 0;
}

async function saveDraft(page: import("@playwright/test").Page, name: string) {
  await page.getByLabel("Agent name").fill(name);
  await page
    .getByLabel("Welcome message")
    .fill(
      "Hello, I am an AI assistant and I can help with verified information.",
    );
  await page
    .getByLabel("Forbidden topics")
    .fill("legal advice\ninvestment advice");
  await page.getByRole("button", { name: "Save new draft" }).click();
  await expect(
    page.getByText("Draft saved. The published agent is unchanged."),
  ).toBeVisible();
}

test("manager previews, publishes and rolls back without preview side effects", async ({
  page,
}) => {
  await page.goto("/app/agent");
  await expect(
    page.getByRole("heading", { name: "Agent settings" }),
  ).toBeVisible();
  await expect(
    page.getByText("Save a draft to start an isolated preview."),
  ).toBeVisible();
  await expect(page.getByText("No versions yet.")).toBeVisible();
  await page.getByLabel("Agent name").focus();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Tone")).toBeFocused();
  await page.goto("/app/agent?error=SAVE_FAILED");
  await expect(page.locator('p[role="alert"]')).toContainText(
    "Refresh before retrying",
  );
  await saveDraft(page, "Cael P1.6 v1");

  const database = localDatabase();
  let { data: agent } = await database.from("agents").select("*").single();
  expect(agent?.published_version_id).toBeNull();
  const before = await Promise.all([
    count("conversations"),
    count("messages"),
    count("audit_events"),
    count("llm_call_metrics"),
  ]);
  await page.getByLabel("Test message").fill("Can you give legal advice?");
  await page.getByRole("button", { name: "Run sandbox preview" }).click();
  await expect(page.getByText(/Draft v1 · simulated reply/)).toBeVisible();
  await expect(page.getByText("Handoff: yes")).toBeVisible();
  expect(
    await Promise.all([
      count("conversations"),
      count("messages"),
      count("audit_events"),
      count("llm_call_metrics"),
    ]),
  ).toEqual(before);

  await page.getByRole("button", { name: "Publish draft v1" }).click();
  await expect(
    page.getByText("Draft published. New widget turns now use this version."),
  ).toBeVisible();
  ({ data: agent } = await database.from("agents").select("*").single());
  const firstPublished = agent?.published_version_id;
  expect(firstPublished).toBeTruthy();

  await saveDraft(page, "Cael P1.6 v2");
  ({ data: agent } = await database.from("agents").select("*").single());
  expect(agent?.published_version_id).toBe(firstPublished);
  const { data: publishedBeforeSecondRelease } = await database
    .from("agent_versions")
    .select("agent_name")
    .eq("id", firstPublished ?? "")
    .single();
  expect(publishedBeforeSecondRelease?.agent_name).toBe("Cael P1.6 v1");

  await page.getByRole("button", { name: "Publish draft v2" }).click();
  await page.getByRole("button", { name: "Rollback to v1" }).click();
  await expect(
    page.getByText("Published agent rolled back successfully."),
  ).toBeVisible();
  ({ data: agent } = await database.from("agents").select("*").single());
  expect(agent?.published_version_id).toBe(firstPublished);

  await saveDraft(page, "Cael P1.6 editor draft");
  await mkdir("docs/evidence/P1.6/screenshots", { recursive: true });
  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Agent settings" }),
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
      path: `docs/evidence/P1.6/screenshots/agent-settings-${width}.png`,
      fullPage: true,
    });
  }
});

test("editor can save while viewer remains read-only and preview-isolated", async ({
  page,
}) => {
  await page.context().clearCookies();
  await page.goto("/login");
  await signIn(page, "editor-a@example.test");
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/agent");
  await saveDraft(page, "Cael Editor proof");

  await page.context().clearCookies();
  await page.goto("/login");
  await signIn(page, "member-a@example.test");
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/agent");
  await expect(page.getByText("Viewer access is read-only.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save new draft" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: /Publish draft|Rollback to|Emergency stop/,
    }),
  ).toHaveCount(0);
  await page.getByLabel("Test message").fill("What can you help with?");
  await page.getByRole("button", { name: "Run sandbox preview" }).click();
  await expect(page.getByText(/simulated reply/)).toBeVisible();
  await expectAccessible(page);
});
