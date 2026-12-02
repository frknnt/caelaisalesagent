import { mkdir } from "node:fs/promises";

import type { Json } from "../../../db/database.types";
import { serverUrl } from "../../../scripts/e2e-environment.mjs";
import { builtInResultTemplates } from "../../../lib/instant-results/templates";
import { expect, expectAccessible, localDatabase, test } from "../support";

test.describe.configure({ mode: "serial" });

const siteId = "a0000000-0000-4000-8000-000000000101";
const organizationId = "a0000000-0000-4000-8000-000000000001";
const editorId = "a4444444-4444-4444-8444-444444444444";
const evidence = "docs/evidence/P2.5/screenshots";

type Demo = {
  key: keyof typeof builtInResultTemplates;
  schemaId: string;
  values: Record<string, string>;
};

const demos: Demo[] = [
  {
    key: "agency-readiness",
    schemaId: crypto.randomUUID(),
    values: {
      primary_goal: "Increase qualified discovery conversations",
      biggest_constraint: "Inconsistent qualification",
    },
  },
  {
    key: "manufacturer-fit",
    schemaId: crypto.randomUUID(),
    values: {
      product_category: "Industrial pump",
      procurement_stage: "Technical research",
    },
  },
  {
    key: "education-path",
    schemaId: crypto.randomUUID(),
    values: {
      learning_goal: "Build a practical analytics portfolio",
      experience_level: "Beginner",
    },
  },
];

test.beforeAll(async () => {
  await mkdir(evidence, { recursive: true });
  const db = localDatabase();
  // The E2E stack may be deliberately reused with --no-build. Remove only
  // this spec's three local fixtures and their session-linked demo results.
  const { data: previousTemplates, error: previousError } = await db
    .from("result_templates")
    .select("id")
    .eq("site_id", siteId)
    .in(
      "template_key",
      demos.map((demo) => demo.key),
    );
  expect(previousError).toBeNull();
  const previousIds = previousTemplates?.map(({ id }) => id) ?? [];
  if (previousIds.length) {
    expect(
      (await db.from("instant_results").delete().in("template_id", previousIds))
        .error,
    ).toBeNull();
  }
  expect(
    (
      await db
        .from("result_templates")
        .delete()
        .eq("site_id", siteId)
        .in(
          "template_key",
          demos.map((demo) => demo.key),
        )
    ).error,
  ).toBeNull();
  for (const demo of demos) {
    const definition = builtInResultTemplates[demo.key];
    const templateId = crypto.randomUUID();
    const templateVersionId = crypto.randomUUID();
    const schemaVersionId = crypto.randomUUID();
    const fields = definition.inputs
      .filter((input) => input.required)
      .map((input) => ({
        id: input.key,
        type: "text",
        label: input.label,
        required: true,
        validations: { maxLength: input.maxLength },
      }));
    const schemaDefinition = {
      contractVersion: 1,
      title: definition.title,
      steps: [
        {
          id: "result_inputs",
          title: "Your snapshot",
          fieldIds: fields.map((field) => field.id),
        },
      ],
      fields,
      successAction: { type: "message", message: "Your result is ready." },
    };
    expect(
      (
        await db.from("result_templates").insert({
          id: templateId,
          organization_id: organizationId,
          site_id: siteId,
          template_key: demo.key,
          name: definition.title,
          vertical: definition.vertical,
          created_by: editorId,
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await db.from("result_template_versions").insert({
          id: templateVersionId,
          template_id: templateId,
          organization_id: organizationId,
          site_id: siteId,
          version_number: 1,
          state: "published",
          definition: definition as unknown as Exclude<Json, null>,
          created_by: editorId,
          published_at: new Date().toISOString(),
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await db
          .from("result_templates")
          .update({ published_version_id: templateVersionId })
          .eq("id", templateId)
      ).error,
    ).toBeNull();
    expect(
      (
        await db.from("conversion_schemas").insert({
          id: demo.schemaId,
          organization_id: organizationId,
          site_id: siteId,
          name: `P2.5 ${demo.key} ${crypto.randomUUID()}`,
          created_by: editorId,
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await db.from("conversion_schema_versions").insert({
          id: schemaVersionId,
          schema_id: demo.schemaId,
          organization_id: organizationId,
          site_id: siteId,
          version_number: 1,
          state: "published",
          definition: schemaDefinition as Exclude<Json, null>,
          created_by: editorId,
          published_at: new Date().toISOString(),
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await db
          .from("conversion_schemas")
          .update({ published_version_id: schemaVersionId })
          .eq("id", demo.schemaId)
      ).error,
    ).toBeNull();
  }
});

for (const [index, demo] of demos.entries()) {
  const definition = builtInResultTemplates[demo.key];
  test(`renders the ${demo.key} result and links it to its session`, async ({
    page,
  }) => {
    const viewport =
      index === 1 ? { width: 1440, height: 950 } : { width: 375, height: 900 };
    await page.setViewportSize(viewport);
    await page.goto(
      `${serverUrl("standard")}/forms/${demo.schemaId}?surface=standalone&result=${demo.key}`,
    );
    for (const input of definition.inputs.filter((field) => field.required))
      await page.getByLabel(`${input.label} *`).fill(demo.values[input.key]!);
    await page.getByRole("button", { name: "Review" }).click();
    await page.getByRole("button", { name: "Submit" }).click();
    await expect(
      page.getByRole("heading", { name: definition.title }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Assumptions" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sources" })).toBeVisible();
    await expect(page.getByText(definition.disclaimer)).toBeVisible();
    await expectAccessible(page);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `${evidence}/${demo.key}-${viewport.width}.png`,
      fullPage: true,
    });

    const { data: result } = await localDatabase()
      .from("instant_results")
      .select("id, session_id, minimized_inputs, structure_hash")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    expect(result?.session_id).toBeTruthy();
    expect(result?.structure_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(result?.minimized_inputs)).not.toContain("@example");

    if (index === 0) {
      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("link", { name: "Download" }).click();
      expect((await downloadPromise).suggestedFilename()).toMatch(
        /^cael-result-.*\.html$/,
      );
      await page.getByRole("button", { name: "Share privately" }).click();
      await expect(page.getByText(/private seven-day link/i)).toBeVisible();
      const privateLink = await page
        .getByRole("link", { name: "Open private link" })
        .getAttribute("href");
      const downloadHref = await page
        .getByRole("link", { name: "Download" })
        .getAttribute("href");
      const match =
        downloadHref?.match(
          /results\/([0-9a-f-]+)\/download\?session=([0-9a-f-]+)/,
        ) ?? null;
      expect(privateLink).toBeTruthy();
      expect(match).toBeTruthy();
      const shared = await page.context().newPage();
      await shared.goto(privateLink!);
      await expect(
        shared.getByRole("heading", { name: definition.title }),
      ).toBeVisible();
      await expect(shared.getByRole("link", { name: "Download" })).toHaveCount(
        0,
      );
      expect(await shared.content()).not.toContain(match![2]);
      await shared.close();

      await page.getByLabel("Email address").fill("visitor@example.test");
      await page.getByRole("button", { name: "Prepare email" }).click();
      await expect(page.getByText(/Confirm that you requested/i)).toBeVisible();
      await page
        .getByLabel(/I requested this transactional result email/)
        .check();
      const emailResponse = await page.evaluate(
        async ({ resultId, sessionId }) => {
          const response = await fetch(
            `/api/conversions/v1/results/${resultId}/email`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                sessionId,
                recipient: "visitor@example.test",
                consent: true,
              }),
            },
          );
          return { status: response.status, body: await response.json() };
        },
        { resultId: match![1]!, sessionId: match![2]! },
      );
      expect(emailResponse.status).toBe(200);
      expect(emailResponse.body.mailto).toMatch(
        /^mailto:visitor%40example\.test/,
      );
      const { data: delivery } = await localDatabase()
        .from("instant_result_deliveries")
        .select(
          "recipient_hash, consent_purpose, consent_text_version, consent_source",
        )
        .eq("result_id", match![1]!)
        .eq("channel", "email")
        .single();
      expect(delivery?.recipient_hash).toMatch(/^[a-f0-9]{64}$/);
      expect(delivery?.recipient_hash).not.toContain("visitor");
      expect(delivery?.consent_purpose).toBe("requested_result_email");
      expect(delivery?.consent_text_version).toBe("instant-result-email-v1");
      expect(delivery?.consent_source).toBe("instant_result");
    }
  });
}

test("keeps the completed submission visible when result generation fails", async ({
  page,
}) => {
  const demo = demos[0]!;
  await page.route("**/api/conversions/v1/results", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"message":"Safe result fallback is unavailable."}',
    }),
  );
  await page.goto(
    `${serverUrl("standard")}/forms/${demo.schemaId}?surface=standalone&result=${demo.key}`,
  );
  const definition = builtInResultTemplates[demo.key];
  for (const input of definition.inputs.filter((field) => field.required))
    await page.getByLabel(`${input.label} *`).fill(demo.values[input.key]!);
  await page.getByRole("button", { name: "Review" }).click();
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("heading", { name: "Complete" })).toBeVisible();
  await expect(
    page.getByText("Safe result fallback is unavailable.", { exact: true }),
  ).toBeVisible();
});
