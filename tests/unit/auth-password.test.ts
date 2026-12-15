import { describe, expect, it } from "vitest";

import {
  linkNeedsPassword,
  readLinkError,
  readLinkSession,
  safeNextPath,
  validateNewPassword,
} from "@/lib/auth/password";

describe("validateNewPassword", () => {
  it("accepts a matching password of 8 characters or more", () => {
    expect(validateNewPassword("abcdefgh", "abcdefgh")).toBeNull();
  });
  it("refuses a short, an over-long or a mismatched password", () => {
    expect(validateNewPassword("abcdefg", "abcdefg")).toBe("too_short");
    expect(validateNewPassword("ş".repeat(37), "ş".repeat(37))).toBe(
      "too_long",
    );
    expect(validateNewPassword("abcdefgh", "abcdefgH")).toBe("mismatch");
  });
});

describe("safeNextPath", () => {
  it("keeps a path on this site", () => {
    expect(safeNextPath("/invite/abc")).toBe("/invite/abc");
  });
  it("sends anything else to the panel", () => {
    for (const value of [
      null,
      "",
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "app",
    ]) {
      expect(safeNextPath(value)).toBe("/app");
    }
  });
});

describe("e-mail link fragment", () => {
  it("reads the session an invite link carries", () => {
    expect(
      readLinkSession(
        "#access_token=at&expires_in=3600&refresh_token=rt&token_type=bearer&type=invite",
      ),
    ).toEqual({ accessToken: "at", refreshToken: "rt", type: "invite" });
    expect(linkNeedsPassword("invite")).toBe(true);
    expect(linkNeedsPassword("recovery")).toBe(true);
    expect(linkNeedsPassword("magiclink")).toBe(false);
  });
  it("has no session without both tokens", () => {
    expect(readLinkSession("")).toBeNull();
    expect(readLinkSession("#access_token=at&type=invite")).toBeNull();
  });
  it("reads the error of an expired link", () => {
    expect(
      readLinkError(
        "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid",
      ),
    ).toBe("otp_expired");
    expect(readLinkError("#access_token=at")).toBeNull();
  });
});
