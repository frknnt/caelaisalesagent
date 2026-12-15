import {
  expect,
  expectPreviewReady,
  lastTurn,
  runTurn,
  signIn,
  test,
} from "../support";

test.describe("smoke", () => {
  test("login -> agent -> preview", async ({ page }) => {
    await page.goto("/app/test-harness");
    await expect(page).toHaveURL(/\/login\?next=%2Fapp%2Ftest-harness$/);
    await signIn(page);

    await expect(page).toHaveURL(/\/app\/test-harness$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Test agent" }),
    ).toBeVisible();
    await expect(page.getByText("Tenant A Internal")).toBeVisible();
    await expect(page.getByText("Says it is an AI agent")).toBeVisible();
    await page.getByRole("link", { name: "Open Preview" }).click();

    await expect(
      page.getByRole("heading", { level: 1, name: "Test preview" }),
    ).toBeVisible();
    const conversation = page.getByRole("log", { name: "Conversation" });
    await expect(conversation).toContainText("an AI agent");
    await expect(conversation).toContainText("No messages yet.");

    await expectPreviewReady(page);
    await runTurn(page, "answer", "What do you sell?");
    await expect(page.getByRole("status")).toHaveText("The agent is writing…");
    await expect(conversation).toContainText("This is a scripted answer.");
    await expect(conversation).toContainText("Fixture source");
    await expect(lastTurn(page, "Outcome")).toHaveText("completed");
    await expect(lastTurn(page, "Webhook deliveries")).toHaveText("1");

    await page.getByRole("button", { name: "Talk to a Person" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "A person has the conversation. The AI agent will not reply.",
    );
    await expect(page.getByLabel("Message")).toBeDisabled();
  });

  test("a wrong password stays on the login page with a safe message", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("İş e-postası").fill("owner-a@example.test");
    await page.getByLabel("Şifre", { exact: true }).fill("not-the-password");
    await page.getByRole("button", { name: "Giriş yap" }).click();
    await expect(page.getByRole("alert").first()).toContainText(
      "E-posta ve şifre eşleşmiyor.",
    );
    await page.goto("/app/test-harness/preview");
    await expect(page).toHaveURL(/\/login\?next=/);
  });

  test("sign-in asks for the password once", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByLabel("Şifre", { exact: true })).toHaveAttribute(
      "autocomplete",
      "current-password",
    );
    await expect(page.getByLabel(/tekrar/)).toHaveCount(0);
  });

  test("setting a password needs a session and a matching repeat, in the browser and on the server", async ({
    page,
  }) => {
    await page.goto("/auth/set-password");
    await expect(page).toHaveURL(/\/login\?next=%2Fapp$/);

    await signIn(page);
    await expect(page).toHaveURL(/\/app$/);
    await page.goto("/auth/set-password?next=/app");
    const password = page.getByLabel("Yeni şifre", { exact: true });
    const repeat = page.getByLabel("Yeni şifre tekrar", { exact: true });
    await password.fill("yeni-sifre-123");
    await repeat.fill("baska-sifre-123");
    await page
      .getByRole("button", { name: "Şifreyi kaydet ve devam et" })
      .click();
    // The browser keeps the form back while the two differ.
    await expect(page).toHaveURL(/\/auth\/set-password\?next=/);
    await expect(page.locator("main").getByRole("alert")).toHaveCount(0);

    // Without the browser check the server still refuses.
    await page.locator("main form").evaluate((form) => {
      (form as HTMLFormElement).noValidate = true;
    });
    await page
      .getByRole("button", { name: "Şifreyi kaydet ve devam et" })
      .click();
    await expect(page.locator("main").getByRole("alert")).toContainText(
      "Girdiğiniz iki şifre aynı değil.",
    );

    await page.locator("main form").evaluate((form) => {
      (form as HTMLFormElement).noValidate = true;
    });
    await page.getByLabel("Yeni şifre", { exact: true }).fill("kisa");
    await page.getByLabel("Yeni şifre tekrar", { exact: true }).fill("kisa");
    await page
      .getByRole("button", { name: "Şifreyi kaydet ve devam et" })
      .click();
    await expect(page.locator("main").getByRole("alert")).toContainText(
      "en az 8 karakter",
    );
  });

  test("the password toggle shows what was typed", async ({ page }) => {
    await page.goto("/login");
    const password = page.getByLabel("Şifre", { exact: true });
    await password.fill("gizli");
    await expect(password).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Şifreyi göster" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await expect(password).toHaveValue("gizli");
  });

  test("a signed-in user without a workspace cannot open the harness", async ({
    page,
  }) => {
    await page.goto("/login");
    await signIn(page, "outsider@example.test");
    await expect(page).toHaveURL(/\/app$/);
    const response = await page.goto("/app/test-harness");
    expect(response?.status()).toBe(404);
  });
});
