import { createHmac } from "node:crypto";
import { mkdir } from "node:fs/promises";

import { createClient } from "@supabase/supabase-js";
import type { Page } from "@playwright/test";

import type { Database } from "../../../db/database.types";
import {
  expect,
  expectAccessible,
  localDatabase,
  ownerAState,
  seedPassword,
  signIn,
  tenantAId,
  test,
} from "../support";

const evidence = "docs/evidence/admin-panel";

/** Synthetic Cael staff member, reused across runs. Local stack only. */
const staffEmail = "platform-admin@example.test";
let staffId = "";
let totpSecret = "";
let lastCounter = -1;

function base32(secret: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secret.replace(/=+$/, "").toUpperCase())
    bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8)
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

/** RFC 6238 code; waits for a fresh 30-second window so no code is reused. */
async function totp() {
  let counter = Math.floor(Date.now() / 30_000);
  while (counter === lastCounter) {
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    counter = Math.floor(Date.now() / 30_000);
  }
  lastCounter = counter;
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hash = createHmac("sha1", base32(totpSecret)).update(message).digest();
  const offset = hash[hash.length - 1]! & 0xf;
  const value = (hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return value.toString().padStart(6, "0");
}

// Each sign-in waits for a fresh 30-second TOTP window.
test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  test.setTimeout(90_000);
  const admin = localDatabase();
  const { data: list } = await admin.auth.admin.listUsers({ perPage: 200 });
  const previous = list?.users.find((user) => user.email === staffEmail);
  if (previous) {
    // A staff member with audit history cannot be deleted (the audit trail is
    // append-only), so a later run reuses the account and resets its MFA.
    staffId = previous.id;
    const factors = await admin.auth.admin.mfa.listFactors({ userId: staffId });
    for (const factor of factors.data?.factors ?? [])
      await admin.auth.admin.mfa.deleteFactor({
        userId: staffId,
        id: factor.id,
      });
    const reset = await admin.auth.admin.updateUserById(staffId, {
      password: seedPassword,
    });
    if (reset.error) throw reset.error;
  } else {
    const { data: created, error } = await admin.auth.admin.createUser({
      email: staffEmail,
      password: seedPassword,
      email_confirm: true,
      user_metadata: { display_name: "Cael Yönetici" },
    });
    if (error || !created.user)
      throw error ?? new Error("staff user not created");
    staffId = created.user.id;
  }
  const granted = await admin.rpc("platform_grant_staff", {
    p_user_id: staffId,
    p_role: "platform_admin",
    p_justification: "E2E yönetici hesabı açıldı",
  });
  if (granted.error) throw granted.error;

  // The staff member enrolls an authenticator with their own session.
  const own = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const signedIn = await own.auth.signInWithPassword({
    email: staffEmail,
    password: seedPassword,
  });
  if (signedIn.error) throw signedIn.error;
  const enrolled = await own.auth.mfa.enroll({ factorType: "totp" });
  if (enrolled.error) throw enrolled.error;
  totpSecret = enrolled.data.totp.secret;
  const verified = await own.auth.mfa.challengeAndVerify({
    factorId: enrolled.data.id,
    code: await totp(),
  });
  if (verified.error) throw verified.error;
});

async function signInWithMfa(page: Page) {
  await page.goto("/login?next=/admin");
  await signIn(page, staffEmail);
  await expect(page).toHaveURL(/\/admin\/mfa/);
  await expect(
    page.getByRole("heading", { name: "İki adımlı doğrulama" }),
  ).toBeVisible();
  await page.getByLabel("Doğrulama kodu").fill(await totp());
  await page.getByRole("button", { name: "Doğrula" }).click();
  await expect(
    page.getByRole("heading", { name: "Genel bakış", exact: true }),
  ).toBeVisible();
}

test.describe("a customer", () => {
  test.use({ storageState: ownerAState });

  test("never sees the management panel", async ({ page }) => {
    const response = await page.goto("/admin");
    expect(response?.status()).toBe(404);
    await expect(page.getByText("Cael Yönetim")).toHaveCount(0);
    const detail = await page.goto(`/admin/customers/${tenantAId}`);
    expect(detail?.status()).toBe(404);
  });
});

test("staff are held at the MFA step before any tenant data", async ({
  page,
}) => {
  await page.goto("/login?next=/admin/log");
  await signIn(page, staffEmail);
  await expect(page).toHaveURL(/\/admin\/mfa/);
  await expect(
    page.getByRole("navigation", { name: "Yönetim menüsü" }),
  ).toHaveCount(0);
  await page.goto(`/admin/customers/${tenantAId}`);
  await expect(page).toHaveURL(/\/admin\/mfa\?next=/);
  await page.getByLabel("Doğrulama kodu").fill("000000");
  await page.getByRole("button", { name: "Doğrula" }).click();
  await expect(page.locator("#mfa-error")).toContainText("Kod doğrulanamadı");
  await expectAccessible(page);
});

for (const width of [375, 1440])
  test(`staff list customers after MFA at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 1000 });
    await signInWithMfa(page);
    const nav = page.getByRole("navigation", { name: "Yönetim menüsü" });
    await expect(nav.getByRole("link", { name: "Personel" })).toBeVisible();
    // Overview: headline tiles and the numbered sections, no overflow.
    await expect(
      page.getByRole("heading", { name: /Dikkat gerektirenler/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Plan dağılımı/ }),
    ).toBeVisible();
    await expectAccessible(page);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
    ).toBe(false);
    await mkdir(evidence, { recursive: true });
    await page.screenshot({
      path: `${evidence}/overview-${width}.png`,
      fullPage: true,
    });

    await nav.getByRole("link", { name: "Müşteriler" }).click();
    await expect(page).toHaveURL(/\/admin\/customers$/);
    await expect(nav.getByRole("link", { name: "Müşteriler" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(
      page.getByRole("link", { name: "Tenant A Internal" }),
    ).toBeVisible();
    await page.getByLabel("Müşteri ara").fill("tenant-b");
    await page.getByLabel("Müşteri ara").press("Enter");
    await expect(page).toHaveURL(/q=tenant-b/);
    await expect(
      page.getByRole("link", { name: "Tenant A Internal" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "Tenant B Internal" }),
    ).toBeVisible();
    await expectAccessible(page);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
    ).toBe(false);
    await page.goto(`/admin/customers/${tenantAId}`);
    await expect(
      page.getByRole("heading", { name: "Tenant A Internal" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
    ).toBe(false);
    await page.screenshot({
      path: `${evidence}/customer-${width}.png`,
      fullPage: true,
    });
  });

test("a limit override is audited for the tenant and can be revoked", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const startedAt = new Date().toISOString();
  // The Cael log is append-only, so each run writes its own justification.
  const justification = `E2E ${Date.now()}: entegrasyon denemesi için artış`;
  await signInWithMfa(page);
  await page.goto(`/admin/customers/${tenantAId}`);
  await expect(
    page.getByRole("heading", { name: "Tenant A Internal" }),
  ).toBeVisible();
  // No customer address in the working area (the staff card shows only
  // the signed-in staff member's own address).
  await expect(
    page.locator("[data-admin-content]").getByText("@example.test"),
  ).toHaveCount(0);

  const form = page.getByRole("form", { name: "Limit değiştir" });
  await form.getByLabel("Limit", { exact: true }).selectOption("connector");
  await form.getByLabel("Sert limit").fill("40");
  await form.getByLabel("Gerekçe türü").selectOption("CUSTOMER_REQUEST");
  await form.getByLabel("Gerekçe", { exact: true }).fill("kısa");
  await form.getByRole("button", { name: "Limiti kaydet" }).click();
  // The browser blocks a too-short justification before it is sent.
  await expect(form.getByRole("status")).toHaveText("");
  await form.getByLabel("Gerekçe", { exact: true }).fill(justification);
  await form.getByRole("button", { name: "Limiti kaydet" }).click();
  await expect(form.getByRole("status")).toContainText(
    "Bağlantı limiti güncellendi",
  );
  await page.reload();
  await expect(
    page.getByRole("row", { name: /Bağlantı/ }).getByText("Özel limit"),
  ).toBeVisible();

  const db = localDatabase();
  const { data: audit } = await db
    .from("audit_events")
    .select("action,actor_user_id,metadata")
    .eq("organization_id", tenantAId)
    .eq("action", "platform.entitlement_override_set")
    .eq("actor_user_id", staffId)
    .gte("occurred_at", startedAt);
  expect(audit).toHaveLength(1);
  expect((audit?.[0]?.metadata as Record<string, string>).reason_code).toBe(
    "CUSTOMER_REQUEST",
  );

  const revoke = page.getByRole("form", { name: "Özel limiti kaldır" });
  await revoke.getByLabel("Limit", { exact: true }).selectOption("connector");
  await revoke.getByLabel("Gerekçe türü").selectOption("WORK_COMPLETED");
  await revoke
    .getByLabel("Gerekçe", { exact: true })
    .fill("E2E: deneme bitti, plan limiti geçerli");
  await revoke.getByRole("button", { name: "Kaldır" }).click();
  await expect(revoke.getByRole("status")).toContainText("plan limiti geçerli");

  await page
    .getByRole("navigation", { name: "Yönetim menüsü" })
    .getByRole("link", { name: "İşlem kaydı" })
    .click();
  await expect(
    page.getByRole("heading", { name: "İşlem kaydı" }),
  ).toBeVisible();
  await expect(page.getByText(justification)).toBeVisible();
  await expectAccessible(page);
  await mkdir(evidence, { recursive: true });
  await page.screenshot({ path: `${evidence}/log-1280.png`, fullPage: true });
});

test("every admin page renders with keyboard navigation", async ({ page }) => {
  test.setTimeout(90_000);
  await signInWithMfa(page);
  for (const [path, heading] of [
    ["/admin/customers", "Müşteriler"],
    ["/admin/log", "İşlem kaydı"],
    ["/admin/pilot", "Pilot programı"],
    ["/admin/marketplace", "Şablon onayı"],
    ["/admin/release-gate", "Yayın kapısı raporları"],
    ["/admin/support", "Destek erişimi"],
    ["/admin/staff", "Personel"],
  ] as const) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
    await expectAccessible(page);
  }
  await page.goto("/admin");
  const first = page
    .getByRole("navigation", { name: "Yönetim menüsü" })
    .getByRole("link")
    .first();
  await first.focus();
  await page.keyboard.press("Tab");
  await expect(
    page
      .getByRole("navigation", { name: "Yönetim menüsü" })
      .getByRole("link", { name: "Müşteriler" }),
  ).toBeFocused();
});
