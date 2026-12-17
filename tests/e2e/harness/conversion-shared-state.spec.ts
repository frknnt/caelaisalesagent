import { mkdir } from "node:fs/promises";

import type { FrameLocator, Page } from "@playwright/test";

import type { Json } from "../../../db/database.types";
import { hostUrl, serverUrl } from "../../../scripts/e2e-environment.mjs";
import { expectAccessible, localDatabase } from "../support";
import {
  expect,
  frame as widgetFrame,
  openWidget,
  siteA,
  test,
} from "../widget/widget-support";

test.describe.configure({ mode: "serial" });

const evidence = "docs/evidence/P2.3/screenshots";
const schemaName = `P2.3 prefill proof ${crypto.randomUUID()}`;
let schemaId = "";
let versionId = "";

const definition = {
  contractVersion: 1,
  title: "Plan your project",
  steps: [
    {
      id: "contact_step",
      title: "Contact",
      fieldIds: ["full_name", "work_email", "phone"],
    },
    {
      id: "project_step",
      title: "Project",
      fieldIds: ["budget", "start_date", "interest", "consent"],
    },
  ],
  fields: [
    { id: "full_name", type: "text", label: "Full name", required: true },
    { id: "work_email", type: "email", label: "Work email", required: true },
    { id: "phone", type: "phone", label: "Phone", required: false },
    {
      id: "budget",
      type: "number",
      label: "Budget",
      required: false,
      validations: { min: 1000, max: 10000000 },
    },
    { id: "start_date", type: "date", label: "Start date", required: false },
    {
      id: "interest",
      type: "select",
      label: "Interest",
      required: true,
      options: [
        { value: "demo", label: "Product demo" },
        { value: "pricing", label: "Pricing" },
      ],
    },
    {
      id: "consent",
      type: "consent",
      label: "Contact permission",
      required: true,
      consent: {
        purpose: "contact",
        text: "I agree to be contacted about this project.",
        textVersion: "contact-v1",
      },
    },
  ],
  successAction: { type: "message", message: "Thank you." },
};

const replies = (page: Page) =>
  widgetFrame(page).locator("#log .msg.assistant");

async function say(page: Page, text: string) {
  const count = await replies(page).count();
  const input = widgetFrame(page).locator("#input");
  await input.fill(text);
  await input.press("Enter");
  await expect(replies(page)).toHaveCount(count + 1, { timeout: 20_000 });
  await expect(replies(page).last()).not.toHaveAttribute("aria-busy", "true", {
    timeout: 20_000,
  });
}

function form(page: Page): FrameLocator {
  return widgetFrame(page).frameLocator("#conversion-frame");
}

async function openCard(page: Page) {
  const toggle = widgetFrame(page).locator("#conversion-toggle");
  if ((await toggle.getAttribute("aria-expanded")) !== "true")
    await toggle.click();
}

async function closeCard(page: Page) {
  const toggle = widgetFrame(page).locator("#conversion-toggle");
  if ((await toggle.getAttribute("aria-expanded")) === "true")
    await toggle.click();
}

// Later specs (P2.2 editor, widget card) pick the most recently updated
// schema of the site: step aside once this file is done.
test.afterAll(async () => {
  if (schemaId)
    await localDatabase()
      .from("conversion_schemas")
      .update({ updated_at: "2000-01-01T00:00:00Z" })
      .eq("id", schemaId);
});

test("publishes a schema with critical fields", async () => {
  const db = localDatabase();
  const { data: site } = await db
    .from("sites")
    .select("organization_id")
    .eq("id", siteA)
    .single();
  const { data: owner } = await db
    .from("memberships")
    .select("user_id")
    .eq("organization_id", site!.organization_id)
    .eq("role", "owner")
    .limit(1)
    .single();
  const { data: schema, error } = await db
    .from("conversion_schemas")
    .insert({
      organization_id: site!.organization_id,
      site_id: siteA,
      name: schemaName,
      created_by: owner!.user_id,
    })
    .select("id")
    .single();
  expect(error).toBeNull();
  const { data: version, error: versionError } = await db
    .from("conversion_schema_versions")
    .insert({
      schema_id: schema!.id,
      organization_id: site!.organization_id,
      site_id: siteA,
      version_number: 1,
      state: "published",
      definition: definition as unknown as NonNullable<Json>,
      created_by: owner!.user_id,
      published_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  expect(versionError).toBeNull();
  await db
    .from("conversion_schemas")
    .update({
      published_version_id: version!.id,
      updated_at: new Date(Date.now() + 60_000).toISOString(),
    })
    .eq("id", schema!.id);
  schemaId = schema!.id;
  versionId = version!.id;
});

test("chat answers prefill the form, low confidence is only offered, and chat <-> form stay in sync", async ({
  page,
  keys,
}) => {
  await mkdir(evidence, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(
    `${hostUrl("shop-a")}/?${new URLSearchParams({ key: keys.a, app: serverUrl("standard") })}`,
  );
  await openWidget(page);
  await say(
    page,
    "Hi, my name is Ada Lovelace. Email ada@example.test, phone +90 532 111 22 33. Budget maybe around 20k, we want to start 2027-03-15.",
  );

  await openCard(page);
  const f = form(page);
  await expect(f.getByLabel("Full name *")).toHaveValue("Ada Lovelace");
  await expect(f.getByLabel("Work email *")).toHaveValue("ada@example.test");
  await expect(f.getByLabel("Phone")).toHaveValue("+90 532 111 22 33");
  await expect(f.getByText("From your chat").first()).toBeVisible();
  // Form -> chat: the card shows how many details are already known.
  await expect(widgetFrame(page).locator("#conversion-status")).toHaveText(
    "4/6",
  );
  await page.screenshot({ path: `${evidence}/chat-prefill-1440.png` });

  // Chat -> form: a changed answer replaces the untouched prefilled value.
  await closeCard(page);
  await say(page, "Sorry, please use ada.new@example.test instead.");
  await openCard(page);
  await expect(f.getByLabel("Work email *")).toHaveValue(
    "ada.new@example.test",
  );
  // The visitor's own edit wins over the conversation.
  await f.getByLabel("Phone").fill("+90 555 444 33 22");
  await f.getByRole("button", { name: "Continue" }).click();

  // Low confidence: offered, not filled.
  await expect(f.getByLabel("Budget", { exact: true })).toHaveValue("");
  const offer = f.getByRole("group", { name: "Suggestion for Budget" });
  await expect(offer).toContainText("20000");
  await expect(f.getByLabel("Start date")).toHaveValue("2027-03-15");
  await f.getByLabel("Budget", { exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${evidence}/chat-low-confidence-1440.png` });
  await page.setViewportSize({ width: 375, height: 812 });
  await f.getByLabel("Budget", { exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${evidence}/chat-low-confidence-375.png` });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await offer.getByRole("button", { name: "Use this" }).click();
  await expect(f.getByLabel("Budget", { exact: true })).toHaveValue("20000");
  await f.getByLabel("Interest *").selectOption("pricing");
  await f.getByLabel(/I agree to be contacted/).check();
  await f.getByRole("button", { name: "Review" }).click();

  // Review: every critical value needs the visitor's confirmation.
  const submit = f.getByRole("button", { name: "Submit" });
  await expect(submit).toBeDisabled();
  await page.screenshot({ path: `${evidence}/chat-review-1440.png` });
  for (const label of ["Work email", "Phone", "Budget", "Start date"])
    await f.getByRole("button", { name: `Confirm ${label}` }).click();
  await expect(f.getByText("Confirmed", { exact: true })).toHaveCount(4);
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(f.getByRole("heading", { name: "Complete" })).toBeVisible();

  const { data: session } = await localDatabase()
    .from("conversion_sessions")
    .select("id, answers, conversation_id, status")
    .eq("schema_id", schemaId)
    .eq("status", "submitted")
    .single();
  expect(session?.conversation_id).not.toBeNull();
  expect(session?.answers).toEqual({
    full_name: "Ada Lovelace",
    work_email: "ada.new@example.test",
    phone: "+90 555 444 33 22",
    budget: 20000,
    start_date: "2027-03-15",
    interest: "pricing",
    consent: true,
  });
  const { data: states } = await localDatabase()
    .from("conversion_session_fields")
    .select("field_id, source, status")
    .eq("session_id", session!.id);
  const byId = Object.fromEntries(
    (states ?? []).map((row) => [row.field_id, row]),
  );
  expect(byId.work_email).toMatchObject({
    source: "conversation_rule",
    status: "confirmed",
  });
  expect(byId.phone).toMatchObject({
    source: "visitor_form",
    status: "confirmed",
  });
  expect(byId.budget?.status).toBe("confirmed");
});

test("a critical value never reaches the submission without confirmation", async ({
  request,
}) => {
  const app = serverUrl("standard");
  const opened = await request.post(`${app}/api/conversions/v1/sessions`, {
    data: { schemaId, versionId, surface: "standalone" },
  });
  const { sessionId } = (await opened.json()) as { sessionId: string };
  const answers = {
    full_name: "Mallory",
    work_email: "mallory@example.test",
    interest: "demo",
    consent: true,
  };
  const refused = await request.post(`${app}/api/conversions/v1/submissions`, {
    data: { sessionId, answers },
  });
  expect(refused.status()).toBe(422);
  expect(await refused.json()).toEqual({
    errors: { work_email: "Please review and confirm this value." },
  });
  // A wrong value is rejected by the field's own validation.
  const wrong = await request.post(`${app}/api/conversions/v1/fields`, {
    data: { sessionId, fieldId: "work_email", action: "set", value: "nope" },
  });
  expect(wrong.status()).toBe(422);
  // Confirming a value other than the stored one does nothing.
  await request.post(`${app}/api/conversions/v1/fields`, {
    data: {
      sessionId,
      fieldId: "work_email",
      action: "set",
      value: answers.work_email,
    },
  });
  const mismatch = await request.post(`${app}/api/conversions/v1/fields`, {
    data: {
      sessionId,
      fieldId: "work_email",
      action: "confirm",
      value: "other@example.test",
    },
  });
  expect(mismatch.status()).toBe(409);
  const { data } = await localDatabase()
    .from("conversion_sessions")
    .select("status, answers")
    .eq("id", sessionId)
    .single();
  expect(data).toEqual({ status: "open", answers: null });
});

test("review screen is responsive and accessible on its own", async ({
  page,
}) => {
  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(
      `${serverUrl("standard")}/forms/${schemaId}?surface=standalone`,
    );
    await expect(page.getByRole("button", { name: "Continue" })).toBeEnabled();
    await page.getByLabel("Full name *").fill("Grace Hopper");
    await page.getByLabel("Work email *").fill("grace@example.test");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Interest *").selectOption("demo");
    await page.getByLabel(/I agree to be contacted/).check();
    await page.getByRole("button", { name: "Review" }).click();
    await expect(
      page.getByRole("heading", { name: "Check before you send" }),
    ).toBeVisible();
    // Error state: submitting is blocked and the reason is announced.
    await expect(page.getByRole("button", { name: "Submit" })).toBeDisabled();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await expectAccessible(page);
    await page.screenshot({
      path: `${evidence}/review-${width}.png`,
      fullPage: true,
    });
    if (width === 375) {
      // Error state: a wrong value cannot be confirmed; the server says why.
      await page.getByRole("button", { name: "Edit Work email" }).click();
      await page.getByLabel("Work email *").fill("grace@invalid");
      await page.getByRole("button", { name: "Continue" }).click();
      await page.getByRole("button", { name: "Review" }).click();
      await page.getByRole("button", { name: "Confirm Work email" }).click();
      await expect(page.locator("#conversion-work_email-error")).toHaveText(
        "Geçersiz e-posta adresi.",
      );
      await expect(
        page.getByRole("alert").filter({ hasText: "There is a problem" }),
      ).toContainText("Geçersiz e-posta adresi.");
      await expectAccessible(page);
      await page.screenshot({
        path: `${evidence}/review-error-375.png`,
        fullPage: true,
      });
      await page.getByRole("button", { name: "Edit Work email" }).click();
      await page.getByLabel("Work email *").fill("grace@example.test");
      await page.getByRole("button", { name: "Continue" }).click();
      await page.getByRole("button", { name: "Review" }).click();
    }
    await page.getByRole("button", { name: "Confirm Work email" }).click();
    await expect(page.getByText("Confirmed", { exact: true })).toBeVisible();
    await expectAccessible(page);
    await page.screenshot({
      path: `${evidence}/review-confirmed-${width}.png`,
      fullPage: true,
    });
  }
});
