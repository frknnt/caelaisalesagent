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
    ["/admin/plans", "Planlar ve fiyatlar"],
    ["/admin/addons", "Ek paketler"],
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

// P7.2 -----------------------------------------------------------------------

test("default plan limits show a required credit ceiling", async ({ page }) => {
  await signInWithMfa(page);
  await page.goto("/admin/plans/manual_default");
  const form = page.getByRole("form", { name: "Plan limitleri" });
  const credits = form.getByLabel("Yanıt kredisi sert limiti");
  await expect(credits).toHaveValue("2400");
  await expect(form.locator("input[required][name^=hard_]")).toHaveCount(9);
  await credits.fill("");
  await credits.press("Enter");
  await expect(credits).toBeFocused();
  await expect(form.locator("input[name=hard_credits]:invalid")).toHaveCount(1);
});

/** Puts the shared local catalog back the way other suites expect it. */
async function restoreCatalog(page: Page, planCreated: boolean) {
  const reason = async (form: ReturnType<Page["getByRole"]>, code: string) => {
    await form.getByLabel("Gerekçe türü").selectOption(code);
    await form
      .getByLabel("Gerekçe", { exact: true })
      .fill(`E2E ${Date.now()}: deneme sonrası eski hale dönüldü`);
  };
  if (planCreated) {
    await page.goto("/admin/plans/ekip_plus");
    // The form streams in after navigation. count() can see zero before it mounts.
    const info = page.getByRole("form", { name: "Plan bilgileri" });
    await expect(info).toBeVisible();
    await info.getByLabel("Görünürlük").selectOption("hidden");
    await reason(info, "POLICY_REVIEW");
    await info.getByRole("button", { name: "Bilgileri kaydet" }).click();
    await expect(info.getByRole("status")).toContainText("Plan kaydedildi");
    const plan = await localDatabase()
      .from("billing_plans")
      .select("visibility")
      .eq("id", "ekip_plus")
      .single();
    expect(plan.error).toBeNull();
    expect(plan.data?.visibility).toBe("hidden");
  }
  await page.goto("/admin/addons");
  await page.locator("summary", { hasText: "Ek kullanıcı" }).click();
  const seat = page.getByRole("form", { name: "Ek kullanıcı düzenle" });
  await seat.getByLabel("Müşteriler satın alabilsin").uncheck();
  await reason(seat, "POLICY_REVIEW");
  await seat.getByRole("button", { name: "Kaydet" }).click();
  await expect(seat.getByRole("status")).toContainText("Ek paket kaydedildi");
  const cap = page.getByRole("form", { name: "Aylık anlık alım sınırı" });
  await cap.getByLabel("Dönem başına").fill("3");
  await reason(cap, "POLICY_REVIEW");
  await cap.getByRole("button", { name: "Sınırı kaydet" }).click();
  await expect(cap.getByRole("status")).toContainText("güncellendi");
}

test("plans, prices and add-ons reach the site and the customer", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  if (!process.env.CI && !process.env.E2E_SUPABASE_WORKDIR)
    throw new Error(
      "Katalog yayın testi için ayrı bir E2E_SUPABASE_WORKDIR kullanın.",
    );
  const run = Date.now();
  const say = (text: string) => `E2E ${run}: ${text}`;
  const reason = async (
    form: ReturnType<Page["getByRole"]>,
    code: string,
    text: string,
  ) => {
    await form.getByLabel("Gerekçe türü").selectOption(code);
    await form.getByLabel("Gerekçe", { exact: true }).fill(say(text));
  };
  // A different price each run: the same price twice is refused.
  const monthly = 1000 + (run % 8000);
  const db = localDatabase();
  let purchaseId: string | null = null;
  let planCreated = false;
  await signInWithMfa(page);

  try {
    // A plan: created hidden, priced, limited, then published.
    await page
      .getByRole("navigation", { name: "Yönetim menüsü" })
      .getByRole("link", { name: "Planlar ve fiyatlar" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Planlar ve fiyatlar", exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Yeni plan" }).click();
    const create = page.getByRole("form", { name: "Yeni plan" });
    await create.getByLabel("Plan adı").fill("E2E Özel");
    await create.getByLabel("Kısa ad").fill("e2e_ozel");
    await create.getByLabel("Görünürlük").selectOption("public");
    await reason(create, "POLICY_REVIEW", "test planı yayın engeli");
    await create.getByRole("button", { name: "Planı oluştur" }).click();
    await expect(create.getByRole("alert")).toContainText(
      "Test planları herkese açık yayınlanamaz.",
    );
    await page.reload();
    await create.getByLabel("Görünürlük").selectOption("hidden");
    await create.getByLabel("Plan adı").fill("Ekip Plus");
    await create.getByLabel("Kısa ad").fill("ekip_plus");
    await create.getByLabel("Kimin için").fill("Büyüyen ekipler");
    await create
      .getByLabel("Özellikler")
      .fill("Ortak gelen kutusu\nCRM bağlantıları");
    await reason(create, "SALES_AGREEMENT", "özel paket denemesi açıldı");
    await create.getByRole("button", { name: "Planı oluştur" }).click();
    await expect(page).toHaveURL(/\/admin\/plans\/ekip_plus/);
    planCreated = true;
    await expect(
      page.getByRole("heading", { name: "Ekip Plus", exact: true }),
    ).toBeVisible();

    const price = page.getByRole("form", { name: "Plan fiyatı" });
    await price.getByLabel("Aylık fiyat (TL, KDV hariç)").fill(String(monthly));
    await price.getByLabel("Yıllık fiyat (TL, KDV hariç)").fill("");
    await reason(price, "POLICY_REVIEW", "deneme fiyatı girildi");
    await price.getByRole("button", { name: "Yeni fiyatı kaydet" }).click();
    await expect(price.getByRole("status")).toContainText(
      "Mevcut müşteriler kilitli fiyatlarında kalır",
    );

    const limits = page.getByRole("form", { name: "Plan limitleri" });
    await limits.getByLabel("Yanıt kredisi sert limiti").fill("2400");
    await limits.getByLabel("Kullanıcı sert limiti").fill("5");
    await reason(limits, "POLICY_REVIEW", "deneme limiti girildi");
    await limits.getByRole("button", { name: "Limitleri kaydet" }).click();
    await expect(limits.getByRole("status")).toContainText(
      "Limitler kaydedildi",
    );

    const info = page.getByRole("form", { name: "Plan bilgileri" });
    await info.getByLabel("Görünürlük").selectOption("public");
    await reason(info, "POLICY_REVIEW", "deneme planı yayınlandı");
    await info.getByRole("button", { name: "Bilgileri kaydet" }).click();
    await expect(info.getByRole("status")).toContainText("Plan kaydedildi");
    await page.reload();
    await expectAccessible(page);
    await mkdir(evidence, { recursive: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({
      path: `${evidence}/plan-1440.png`,
      fullPage: true,
    });

    // The pricing page shows the published price without a session.
    const visitor = await browser.newContext();
    const site = await visitor.newPage();
    await site.goto("/pricing");
    const card = site.getByRole("listitem", { name: "Ekip Plus" });
    await expect(card).toBeVisible();
    await expect(card.getByText("Yanıt kredisi / ay")).toBeVisible();
    await expect(card.getByText("2.400", { exact: true })).toBeVisible();
    await expect(site.getByText("E2E Özel")).toHaveCount(0);
    await expect(card.getByText("+ KDV / ay")).toBeVisible();
    await expect(card.getByText(/\d\.?\d{3}/).first()).toBeVisible();
    await site.setViewportSize({ width: 375, height: 812 });
    await expect(card).toBeVisible();
    await expect(site.getByText("E2E Özel")).toHaveCount(0);
    await site.screenshot({
      path: "test-results/screens/f05-pricing-375.png",
      fullPage: true,
    });
    await visitor.close();

    // An add-on: priced, on sale, with room for repeated local runs.
    await page.goto("/admin/addons");
    await expect(
      page.getByRole("heading", { name: "Ek paketler", exact: true }),
    ).toBeVisible();
    await page.locator("summary", { hasText: "Ek kullanıcı" }).click();
    const seat = page.getByRole("form", { name: "Ek kullanıcı düzenle" });
    await seat.getByLabel("Fiyat (TL, KDV hariç)").fill("500");
    await seat.getByLabel("Müşteriler satın alabilsin").check();
    await reason(seat, "POLICY_REVIEW", "ek kullanıcı satışa açıldı");
    await seat.getByRole("button", { name: "Kaydet" }).click();
    await expect(seat.getByRole("status")).toContainText("Ek paket kaydedildi");
    const cap = page.getByRole("form", { name: "Aylık anlık alım sınırı" });
    await cap.getByLabel("Dönem başına").fill("100");
    await reason(cap, "POLICY_REVIEW", "deneme için sınır yükseltildi");
    await cap.getByRole("button", { name: "Sınırı kaydet" }).click();
    await expect(cap.getByRole("status")).toContainText("güncellendi");

    // The tenant owner buys it after confirming the price.
    const owner = await browser.newContext({ storageState: ownerAState });
    const panel = await owner.newPage();
    await panel.setViewportSize({ width: 1440, height: 1000 });
    await panel.goto("/app/plans");
    const customerCard = panel.getByRole("listitem", { name: "Ekip Plus" });
    await expect(customerCard.getByText("+ KDV / ay")).toBeVisible();
    await expect(customerCard.getByText("Yanıt kredisi / ay")).toBeVisible();
    await expect(
      customerCard.getByText("2.400", { exact: true }),
    ).toBeVisible();
    await expect(panel.getByText("E2E Özel")).toHaveCount(0);
    await panel.screenshot({
      path: "test-results/screens/f05-plans-1440.png",
      fullPage: true,
    });
    await expect(
      customerCard.getByText(monthly.toLocaleString("tr-TR"), { exact: false }),
    ).toBeVisible();
    await expect(
      customerCard.getByRole("button", { name: "Bu planı talep et" }),
    ).toBeVisible();
    await expectAccessible(panel);
    await expect(
      panel.getByRole("button", { name: "Talebi geri al" }),
    ).toHaveCount(0);
    const request = customerCard.getByRole("button", {
      name: "Bu planı talep et",
    });
    await request.focus();
    await panel.keyboard.press("Enter");
    await expect(
      customerCard.getByText("Talep edildi · Cael inceliyor"),
    ).toBeVisible();
    await panel.getByRole("button", { name: "Talebi geri al" }).click();
    await expect(request).toBeVisible();
    await panel
      .getByRole("link", { name: "Abonelik", exact: true })
      .last()
      .click();
    await expect(panel).toHaveURL(/\/app\/billing$/);
    await panel.getByRole("button", { name: "Ek kullanıcı ekle" }).click();
    const dialog = panel.getByRole("dialog", {
      name: "Ek kullanıcı eklensin mi?",
    });
    await expect(dialog.getByText(/500.*\+ KDV/).first()).toBeVisible();
    await expect(dialog.getByText(/Bu dönem, .* tarihine kadar/)).toBeVisible();
    await expectAccessible(panel);
    await panel.screenshot({ path: `${evidence}/addon-confirm-1440.png` });
    await dialog.getByRole("button", { name: "Onayla ve ekle" }).click();
    // Nothing is bought without ticking the confirmation.
    await expect(
      dialog.getByRole("heading", { name: "Ek kullanıcı eklensin mi?" }),
    ).toBeVisible();
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Onayla ve ekle" }).click();
    const done = panel.getByRole("dialog", { name: "Ek kullanıcı eklendi" });
    await expect(done.getByRole("status")).toContainText("Ek paket açıldı");
    await done.getByRole("button", { name: "Kapat" }).first().click();
    await expect(panel.getByText("Bu dönem aldıklarınız")).toBeVisible();
    await panel.setViewportSize({ width: 375, height: 812 });
    await panel.screenshot({
      path: `${evidence}/customer-plans-375.png`,
      fullPage: true,
    });
    await owner.close();

    const { data: audit } = await db
      .from("audit_events")
      .select("action,metadata")
      .eq("organization_id", tenantAId)
      .eq("action", "billing.addon_purchased")
      .order("occurred_at", { ascending: false })
      .limit(1);
    expect((audit?.[0]?.metadata as Record<string, string>).addon_key).toBe(
      "seat",
    );
    const { data: bought } = await db
      .from("billing_addon_purchases")
      .select("id,status,price_kurus")
      .eq("organization_id", tenantAId)
      .order("created_at", { ascending: false })
      .limit(1);
    expect(bought?.[0]).toMatchObject({ status: "active", price_kurus: 50000 });
    purchaseId = bought![0]!.id;

    // Cael sees it on the to-invoice list and closes it.
    await page.goto("/admin/addons");
    const invoices = page.getByRole("region", { name: /Faturalanacaklar/ });
    // Oldest first would be any earlier run's; pick this run's purchase.
    const item = invoices
      .getByRole("listitem")
      .filter({ has: page.locator(`input[value="${purchaseId!}"]`) });
    await expect(item).toContainText("Ek kullanıcı");
    await item.locator("summary").click();
    const invoice = item.getByRole("form");
    await reason(invoice, "WORK_COMPLETED", "aralık faturasına eklendi");
    await invoice.getByRole("button", { name: "Faturalandı" }).click();
    // An invoiced purchase leaves the list.
    await expect(item).toHaveCount(0);
    await expect
      .poll(async () => {
        const { data } = await db
          .from("billing_addon_purchases")
          .select("invoiced_at")
          .eq("id", purchaseId!)
          .single();
        return data?.invoiced_at ?? null;
      })
      .not.toBeNull();
    await page.setViewportSize({ width: 375, height: 812 });
    await page.reload();
    await expectAccessible(page);
    await page.screenshot({
      path: `${evidence}/addons-375.png`,
      fullPage: true,
    });
  } finally {
    // Local test data only: other suites expect tenant A without add-ons.
    if (purchaseId)
      await db.from("billing_addon_purchases").delete().eq("id", purchaseId);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await restoreCatalog(page, planCreated);
  }
});
