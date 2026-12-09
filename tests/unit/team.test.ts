import { describe, expect, it } from "vitest";

import {
  assignableRoles,
  canManageMember,
  invitableRoles,
  parseInvite,
  teamErrorMessage,
} from "@/lib/workspace/team";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

describe("team rules", () => {
  it("matches the database: admins cannot create or manage admins", () => {
    expect(invitableRoles("owner")).toContain("admin");
    expect(invitableRoles("admin")).not.toContain("admin");
    expect(invitableRoles("editor")).toEqual([]);
    expect(canManageMember("admin", "editor")).toBe(true);
    expect(canManageMember("admin", "admin")).toBe(false);
    expect(canManageMember("admin", "owner")).toBe(false);
    expect(canManageMember("sales", "viewer")).toBe(false);
    expect(assignableRoles("admin")).not.toContain("owner");
  });

  it("normalizes a valid invite and refuses bad input", () => {
    expect(
      parseInvite(
        form({ email: " Ayse@Example.TEST ", role: "sales" }),
        "owner",
      ),
    ).toEqual({ email: "ayse@example.test", role: "sales" });
    expect(
      parseInvite(form({ email: "not-an-email", role: "sales" }), "owner"),
    ).toEqual({ error: "Geçerli bir e-posta adresi girin." });
    expect(
      parseInvite(form({ email: "a@b.test", role: "admin" }), "admin"),
    ).toEqual({ error: "Bu rolü davet edemezsiniz." });
    expect(
      parseInvite(form({ email: "a@b.test", role: "owner" }), "owner"),
    ).toEqual({ error: "Bu rolü davet edemezsiniz." });
  });

  it("turns database errors into Turkish messages", () => {
    expect(teamErrorMessage({ message: "last_owner_required" })).toBe(
      "Çalışma alanında en az bir sahip kalmalı.",
    );
    expect(teamErrorMessage({ code: "23505" })).toBe(
      "Bu e-posta için bekleyen bir davet zaten var.",
    );
    expect(teamErrorMessage({})).toMatch(/tamamlanamadı/);
  });
});
