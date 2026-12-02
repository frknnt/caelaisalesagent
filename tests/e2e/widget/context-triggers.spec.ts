import { mkdir } from "node:fs/promises";

import { expectAccessible, localDatabase } from "../support";
import type { Json } from "../../../db/database.types";
import {
  expect,
  appUrl,
  frame,
  hostPage,
  launcher,
  panel,
  siteA,
  test,
} from "./widget-support";

const prefix = "P2.4 browser";
const schemaName = `${prefix} schema ${crypto.randomUUID()}`;
let publishedSchemaId = "";

async function schemaId() {
  if (publishedSchemaId) return publishedSchemaId;
  const db = localDatabase();
  const { data: site, error: siteError } = await db
    .from("sites")
    .select("organization_id")
    .eq("id", siteA)
    .single();
  if (siteError) throw siteError;
  const { data: owner, error: ownerError } = await db
    .from("memberships")
    .select("user_id")
    .eq("organization_id", site.organization_id)
    .eq("role", "owner")
    .limit(1)
    .single();
  if (ownerError) throw ownerError;
  const { data: schema, error: schemaError } = await db
    .from("conversion_schemas")
    .insert({
      organization_id: site.organization_id,
      site_id: siteA,
      name: schemaName,
      created_by: owner.user_id,
    })
    .select("id")
    .single();
  if (schemaError) throw schemaError;
  const definition = {
    contractVersion: 1,
    title: "Contact the right team",
    steps: [{ id: "step_one", title: "Contact", fieldIds: ["full_name"] }],
    fields: [
      { id: "full_name", type: "text", label: "Full name", required: true },
    ],
    successAction: { type: "message", message: "Thanks" },
  } as unknown as NonNullable<Json>;
  const { data: version, error: versionError } = await db
    .from("conversion_schema_versions")
    .insert({
      schema_id: schema.id,
      organization_id: site.organization_id,
      site_id: siteA,
      version_number: 1,
      state: "published",
      definition,
      created_by: owner.user_id,
      published_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (versionError) throw versionError;
  const { error: publishError } = await db
    .from("conversion_schemas")
    .update({ published_version_id: version.id })
    .eq("id", schema.id);
  if (publishError) throw publishError;
  publishedSchemaId = schema.id;
  return publishedSchemaId;
}

async function addTrigger(
  values: Partial<
    import("../../../db/database.types").Database["public"]["Tables"]["widget_triggers"]["Insert"]
  >,
) {
  const { data, error } = await localDatabase()
    .from("widget_triggers")
    .insert({
      organization_id: "a0000000-0000-4000-8000-000000000001",
      site_id: siteA,
      name: `${prefix} ${crypto.randomUUID()}`,
      kind: "page",
      cta_text: "Get the right form",
      conversion_schema_id: await schemaId(),
      ...values,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

test.afterEach(async () => {
  await localDatabase()
    .from("widget_triggers")
    .delete()
    .like("name", `${prefix}%`);
});

test.afterAll(async () => {
  if (publishedSchemaId) {
    await localDatabase()
      .from("conversion_schemas")
      .delete()
      .eq("id", publishedSchemaId);
  }
});

const suggestion = (page: import("@playwright/test").Page) =>
  page.locator("cael-widget .proactive");

test("page and campaign context open the mapped form once", async ({
  page,
  keys,
}) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await addTrigger({
    match_path_prefix: "/",
    match_utm_source: "google",
    match_utm_campaign: "spring",
    match_campaign: "partner-launch",
    match_custom_key: "segment",
    match_custom_value: "enterprise",
    result_template_key: "agency-readiness",
  });

  await page.goto(
    hostPage("shop-a", {
      key: keys.a,
      utm_source: "google",
      utm_campaign: "spring",
    }),
  );
  await expect(launcher(page)).toBeVisible();
  await expect(suggestion(page)).toHaveCount(0);
  await page.evaluate(() =>
    dispatchEvent(
      new CustomEvent("cael:context", {
        detail: {
          campaign: "Partner Launch",
          context: { segment: "enterprise", email: "drop@example.test" },
          consent: false,
        },
      }),
    ),
  );

  const prompt = suggestion(page);
  await expect(prompt).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await expectAccessible(page);
  await mkdir("docs/evidence/P2.4/screenshots", { recursive: true });
  await page.screenshot({
    path: "docs/evidence/P2.4/screenshots/proactive-375.png",
    fullPage: true,
  });
  const cta = prompt.getByRole("button", { name: "Get the right form" });
  await cta.focus();
  await expect(cta).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(panel(page)).toBeVisible();
  await expect(frame(page).locator("#conversion-card")).toBeVisible();
  await expect(frame(page).locator("#conversion-toggle")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(frame(page).locator("#conversion-frame")).toHaveAttribute(
    "data-src",
    /result=agency-readiness/,
  );

  await page.evaluate(() => {
    history.pushState({}, "", "/another?utm_source=google&utm_campaign=spring");
    history.pushState({}, "", "/?utm_source=google&utm_campaign=spring");
  });
  await expect(suggestion(page)).toHaveCount(0);
});

test("spoofed UTM cannot select a mapping and SPA route changes are re-evaluated", async ({
  page,
  keys,
}) => {
  await addTrigger({
    match_path_prefix: "/pricing",
    match_utm_source: "google",
  });
  await page.goto(hostPage("shop-a", { key: keys.a, utm_source: "evil" }));
  await expect(suggestion(page)).toHaveCount(0);

  await page.evaluate(() =>
    history.pushState({}, "", "/pricing?utm_source=google&utm_term=private"),
  );
  await expect(suggestion(page)).toBeVisible();
  await suggestion(page)
    .getByRole("button", { name: "Bu öneriyi kapat" })
    .click();
  await page.evaluate(() => {
    history.replaceState({}, "", "/elsewhere");
    history.replaceState({}, "", "/pricing?utm_source=google");
  });
  await expect(suggestion(page)).toHaveCount(0);
});

test("return visits stay off after storage consent is rejected", async ({
  page,
  keys,
}) => {
  const ruleId = await addTrigger({ kind: "return_visit" });
  await page.addInitScript(
    ({ storageKey, id }) => {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          visits: 4,
          lastSeen: Date.now() - 3_600_000,
          shown: { [id]: [] },
          mutedUntil: 0,
        }),
      );
    },
    { storageKey: `cael.prompt.v1.${keys.a.slice(-8)}`, id: ruleId },
  );
  await page.goto(hostPage("shop-a", { key: keys.a }));
  await expect(launcher(page)).toBeVisible();
  await expect(suggestion(page)).toHaveCount(0);
  expect(
    await page.evaluate(
      (key) => localStorage.getItem(key),
      `cael.prompt.v1.${keys.a.slice(-8)}`,
    ),
  ).toBeNull();
});

test("scroll and exit intent prompts respect the shared frequency gap", async ({
  page,
  keys,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await addTrigger({ kind: "scroll", scroll_percent: 10, priority: 20 });
  await addTrigger({ kind: "exit_intent", priority: 10 });
  await page.goto(hostPage("shop-a", { key: keys.a }));
  await expect(launcher(page)).toBeVisible();
  await page.evaluate(() => {
    document.body.style.minHeight = "3000px";
    scrollTo(0, 800);
  });
  await expect(suggestion(page)).toBeVisible();
  await expectAccessible(page);
  await mkdir("docs/evidence/P2.4/screenshots", { recursive: true });
  await page.screenshot({
    path: "docs/evidence/P2.4/screenshots/proactive-1440.png",
    fullPage: true,
  });
  await suggestion(page)
    .getByRole("button", { name: "Bu öneriyi kapat" })
    .click();
  await page.mouse.move(10, 10);
  await page.mouse.move(10, -1);
  await expect(suggestion(page)).toHaveCount(0);
});

test("a context API failure leaves the conversation usable", async ({
  page,
  keys,
}) => {
  await addTrigger({ match_path_prefix: "/" });
  await page.route(`${appUrl}/api/widget/v1/context`, (route) =>
    route.fulfill({
      status: 503,
      body: '{"error":{"code":"WIDGET_UNAVAILABLE"}}',
    }),
  );
  await page.goto(hostPage("shop-a", { key: keys.a }));
  await expect(suggestion(page)).toBeVisible();
  await suggestion(page)
    .getByRole("button", { name: "Get the right form" })
    .click();
  await expect(frame(page).locator("#state")).toHaveAttribute(
    "data-state",
    "ready",
  );
  await expect(frame(page).locator("#conversion-toggle")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
});
