import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  role: "owner",
  rpc: vi.fn(),
  remove: vi.fn(async () => ({ error: null })),
  redirect: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/auth/guard", () => ({
  requireAuthorization: async () => ({
    activeMembership: { role: mocks.role },
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc: mocks.rpc }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    storage: { from: () => ({ remove: mocks.remove }) },
  }),
}));

import { deleteSiteAction } from "@/app/app/danger-zone/actions";

const run = () => {
  const form = new FormData();
  form.set("siteId", "a0000000-0000-4000-8000-000000000101");
  form.set("confirmation", "Site");
  return deleteSiteAction({ status: "idle", message: "" }, form);
};

describe("deleteSiteAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.role = "owner";
  });

  it("refuses anyone but the owner", async () => {
    mocks.role = "admin";
    expect((await run())?.status).toBe("error");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("removes no files when the database refuses", async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { message: "confirmation_mismatch" },
    });
    expect((await run())?.message).toContain("eşleşmedi");
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("removes the stored files and returns to the list", async () => {
    mocks.rpc.mockResolvedValue({
      data: { files: [{ bucket: "knowledge-sources", path: "org/site/a" }] },
      error: null,
    });
    await run();
    expect(mocks.remove).toHaveBeenCalledWith(["org/site/a"]);
    expect(mocks.redirect).toHaveBeenCalledWith("/app");
  });
});
