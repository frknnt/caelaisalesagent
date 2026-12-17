import { beforeEach, describe, expect, it, vi } from "vitest";

const reset = vi.fn();
const warn = vi.fn();
const info = vi.fn();

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ delete: vi.fn() }),
}));
vi.mock("@/lib/env", () => ({
  readRuntimeConfig: () => ({
    ok: true,
    value: { appBaseUrl: "https://app.example.test" },
  }),
}));
vi.mock("@/lib/observability/logger", () => ({
  createLogger: () => ({ warn, info }),
}));
vi.mock("@/lib/observability/request-context", () => ({
  readRequestContext: () => ({}),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ auth: { resetPasswordForEmail: reset } }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { requestPasswordReset } from "@/lib/auth/actions";

const submit = async (email: string) => {
  const form = new FormData();
  form.set("email", email);
  try {
    await requestPasswordReset(form);
  } catch (error) {
    return (error as Error).message.replace("REDIRECT:", "");
  }
  return null;
};

describe("password reset request", () => {
  beforeEach(() => {
    reset.mockReset();
    warn.mockReset();
    info.mockReset();
  });

  it("refuses an address that is not an e-mail, without sending", async () => {
    expect(await submit("not-an-email")).toBe("/forgot-password?error=email");
    expect(reset).not.toHaveBeenCalled();
  });

  it("sends a link that lands on the password page", async () => {
    reset.mockResolvedValue({ error: null });
    expect(await submit("  Owner@Example.TEST ")).toBe(
      "/forgot-password?sent=1",
    );
    expect(reset).toHaveBeenCalledWith("owner@example.test", {
      redirectTo: "https://app.example.test/auth/confirm?next=/app",
    });
  });

  it("answers the same when sending fails, and never logs the address", async () => {
    reset.mockResolvedValue({
      error: { code: "user_not_found", status: 400 },
    });
    expect(await submit("nobody@example.test")).toBe("/forgot-password?sent=1");
    expect(JSON.stringify(warn.mock.calls)).not.toContain("nobody");
  });

  it("tells the user to wait when rate limited", async () => {
    reset.mockResolvedValue({ error: { code: "over_limit", status: 429 } });
    expect(await submit("owner@example.test")).toBe(
      "/forgot-password?error=rate_limited",
    );
  });
});
