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
  await page.getByLabel("AI temsilcisi adı").fill(name);
  await page
    .getByLabel("Karşılama mesajı")
    .fill(
      "Hello, I am an AI assistant and I can help with verified information.",
    );
  await page
    .getByLabel("Kapsam dışı konular")
    .fill("legal advice\ninvestment advice");
  await page.evaluate(() => {
    const form = Array.from(document.querySelectorAll('button[type="submit"]'))
      .find((button) => button.textContent?.includes("Yeni taslağı kaydet"))
      ?.closest("form");
    for (const [name, value] of [
      ["provider", "customer-injected-provider"],
      ["model", "customer-injected-model"],
      ["perCallCostLimit", "999"],
      ["dailyCostLimit", "999"],
      ["rateLimitPerMinute", "120"],
    ] as const) {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = name;
      input.value = value;
      form?.append(input);
    }
  });
  await page.getByRole("button", { name: "Yeni taslağı kaydet" }).click();
  await expect(
    page.getByText("Taslak kaydedildi. Yayındaki AI temsilcisi değişmedi."),
  ).toBeVisible();
}

test("manager previews, publishes and rolls back without preview side effects", async ({
  page,
}) => {
  await page.goto("/app/agent");
  await expect(
    page.getByRole("heading", { name: "Rol ve davranış" }),
  ).toBeVisible();
  await expect(page.getByLabel("Sağlayıcı")).toHaveCount(0);
  await expect(page.getByLabel("Model")).toHaveCount(0);
  await page.getByLabel("AI temsilcisi adı").focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("combobox", { name: "Rol", exact: true }),
  ).toBeFocused();
  await page.goto("/app/agent?error=SAVE_FAILED");
  await expect(page.locator('p[role="alert"]')).toContainText(
    "sayfayı yenileyin",
  );
  await saveDraft(page, "Cael P1.6 v1");
  await page.getByRole("link", { name: "Test ve yayına git" }).click();
  await expect(page).toHaveURL(/\/app\/deploy/);

  const database = localDatabase();
  let { data: agent } = await database.from("agents").select("*").single();
  expect(agent?.published_version_id).toBeNull();
  const { data: protectedDraft } = await database
    .from("agent_versions")
    .select("provider, model, rate_limit_per_minute")
    .eq("id", agent?.draft_version_id ?? "")
    .single();
  expect(protectedDraft?.provider).not.toBe("customer-injected-provider");
  expect(protectedDraft?.model).not.toBe("customer-injected-model");
  expect(protectedDraft?.rate_limit_per_minute).not.toBe(120);
  const before = await Promise.all([
    count("conversations"),
    count("messages"),
    count("audit_events"),
    count("llm_call_metrics"),
  ]);
  await page.getByLabel("Test mesajı").fill("Can you give legal advice?");
  await page
    .getByRole("button", { name: "Yalıtılmış önizlemeyi çalıştır" })
    .click();
  await expect(
    page.getByText(/Taslak v1 · simüle edilmiş yanıt/),
  ).toBeVisible();
  await expect(page.getByText("İnsan devri: evet")).toBeVisible();
  expect(
    await Promise.all([
      count("conversations"),
      count("messages"),
      count("audit_events"),
      count("llm_call_metrics"),
    ]),
  ).toEqual(before);

  await page
    .getByRole("button", { name: "Taslak v1 sürümünü yayınla" })
    .click();
  await expect(
    page.getByText(
      "Taslak yayınlandı. Yeni konuşmalar artık bu sürümü kullanıyor.",
    ),
  ).toBeVisible();
  ({ data: agent } = await database.from("agents").select("*").single());
  const firstPublished = agent?.published_version_id;
  expect(firstPublished).toBeTruthy();

  await page.goto("/app/agent");
  await saveDraft(page, "Cael P1.6 v2");
  await page.getByRole("link", { name: "Test ve yayına git" }).click();
  ({ data: agent } = await database.from("agents").select("*").single());
  expect(agent?.published_version_id).toBe(firstPublished);
  const { data: publishedBeforeSecondRelease } = await database
    .from("agent_versions")
    .select("agent_name")
    .eq("id", firstPublished ?? "")
    .single();
  expect(publishedBeforeSecondRelease?.agent_name).toBe("Cael P1.6 v1");

  await page
    .getByRole("button", { name: "Taslak v2 sürümünü yayınla" })
    .click();
  await page.getByRole("button", { name: "v1 sürümüne dön" }).click();
  await expect(
    page.getByText("Yayındaki temsilci önceki sürüme geri alındı."),
  ).toBeVisible();
  ({ data: agent } = await database.from("agents").select("*").single());
  expect(agent?.published_version_id).toBe(firstPublished);

  await page.goto("/app/agent");
  await saveDraft(page, "Cael P1.6 editor draft");
  await mkdir("docs/evidence/P1.6/screenshots", { recursive: true });
  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Rol ve davranış" }),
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
  await expect(
    page.getByText("Görüntüleyici erişimi salt okunurdur.", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Yeni taslağı kaydet" }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Test ve yayına git" }).click();
  await expect(
    page.getByRole("button", {
      name: /sürümünü yayınla|sürümüne dön|Temsilciyi durdur/,
    }),
  ).toHaveCount(0);
  await page.getByLabel("Test mesajı").fill("What can you help with?");
  await page
    .getByRole("button", { name: "Yalıtılmış önizlemeyi çalıştır" })
    .click();
  await expect(page.getByText(/simüle edilmiş yanıt/)).toBeVisible();
  await expectAccessible(page);
});
