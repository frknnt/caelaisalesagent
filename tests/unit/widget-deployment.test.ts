import { describe, expect, it } from "vitest";
import {
  hostReady,
  widgetDeployment,
  widgetHealth,
} from "@/lib/widget/deployment";

const live = {
  environment: "production",
  public_key: "current",
  revoked_at: null,
  expires_at: null,
};
const revoked = {
  ...live,
  public_key: "old",
  revoked_at: "2026-12-08T00:00:00Z",
};
const now = Date.parse("2026-12-16T00:00:00Z");
describe("widget deployment", () => {
  it("flags the installed key even with an active replacement", () => {
    expect(widgetDeployment([live, revoked], "old", now)).toEqual({
      active: [live],
      problem: "revoked",
      replacement: true,
    });
  });
  it("clears the warning after rotation without reusing revoked keys", () => {
    expect(widgetDeployment([live, revoked], "current", now)).toEqual({
      active: [live],
      problem: null,
      replacement: true,
    });
  });
  it("reports revocation when no production key remains", () => {
    expect(widgetDeployment([revoked], undefined, now).problem).toBe("revoked");
  });
  it("never attributes a different site's configured key or a preview revocation to this site", () => {
    expect(widgetDeployment([live, revoked], "other", now).problem).toBeNull();
    expect(
      widgetDeployment([{ ...revoked, environment: "preview" }], "old", now)
        .problem,
    ).toBeNull();
    expect(widgetDeployment([], "old", now).problem).toBeNull();
  });
  it("treats expiry at the exact boundary as inactive", () => {
    expect(
      widgetDeployment(
        [{ ...live, expires_at: new Date(now).toISOString() }],
        "current",
        now,
      ),
    ).toEqual({ active: [], problem: "expired", replacement: false });
  });
});

const verified = {
  environment: "production",
  verification_method: "dns_txt",
  verified_at: "2026-12-01T00:00:00Z",
  expires_at: null,
};
const hour = (offset: number) =>
  new Date(now - offset * 60 * 60 * 1000).toISOString();

describe("widget health", () => {
  it("is healthy with a live key and a verified host", () => {
    expect(
      widgetHealth(
        {
          keys: [live],
          domains: [verified],
          denials: [],
          configured: "current",
        },
        now,
      ),
    ).toMatchObject({
      problem: null,
      noHost: false,
      denied: 0,
      staleKeyInUse: false,
    });
  });
  it("cannot open anywhere without a ready host for an active key", () => {
    const pending = {
      ...verified,
      verification_method: null,
      verified_at: null,
    };
    const legacy = { ...verified, verification_method: null };
    for (const domain of [pending, legacy]) {
      expect(
        widgetHealth(
          {
            keys: [live],
            domains: [domain],
            denials: [],
            configured: undefined,
          },
          now,
        ).noHost,
      ).toBe(true);
    }
    // A verified production host does not help a key that is only preview.
    expect(
      widgetHealth(
        {
          keys: [{ ...live, environment: "preview" }],
          domains: [verified],
          denials: [],
          configured: undefined,
        },
        now,
      ).noHost,
    ).toBe(true);
  });
  it("a revoked key alone leaves no usable host and no live key", () => {
    expect(
      widgetHealth(
        {
          keys: [revoked],
          domains: [verified],
          denials: [],
          configured: "old",
        },
        now,
      ),
    ).toMatchObject({ problem: "revoked", noHost: true, noLiveKey: true });
  });
  it("counts refusals of the last 24 hours by reason and ignores the rest", () => {
    const health = widgetHealth(
      {
        keys: [live],
        domains: [verified],
        configured: "current",
        denials: [
          { reason: "revoked_key", bucket: hour(1), denials: 3 },
          { reason: "revoked_key", bucket: hour(23.5), denials: 2 },
          { reason: "domain_not_allowed", bucket: hour(2), denials: 4 },
          { reason: "revoked_key", bucket: hour(26), denials: 50 },
          { reason: "unknown", bucket: hour(1), denials: 9 },
        ],
      },
      now,
    );
    expect(health.denied).toBe(9);
    expect(health.recent).toEqual({ revoked_key: 5, domain_not_allowed: 4 });
    expect(health.staleKeyInUse).toBe(true);
  });
  it("treats a preview host as ready only until it expires", () => {
    const preview = {
      environment: "preview",
      verification_method: null,
      verified_at: null,
      expires_at: hour(-1),
    };
    expect(hostReady(preview, now)).toBe(true);
    expect(hostReady({ ...preview, expires_at: hour(0) }, now)).toBe(false);
  });
  it("a stale key refused before the newest live key may already be fixed", () => {
    const denial = {
      reason: "revoked_key",
      bucket: hour(2),
      denials: 1,
      last_denied_at: hour(1.5),
    };
    const input = (createdAt: string) => ({
      keys: [{ ...live, created_at: createdAt }],
      domains: [verified],
      denials: [denial],
      configured: undefined,
    });
    expect(widgetHealth(input(hour(1)), now).staleKeyInUse).toBe(false);
    expect(widgetHealth(input(hour(3)), now).staleKeyInUse).toBe(true);
  });
  it("leaves a site that never had a key alone", () => {
    expect(
      widgetHealth(
        { keys: [], domains: [], denials: [], configured: undefined },
        now,
      ),
    ).toMatchObject({ problem: null, noHost: false, staleKeyInUse: false });
  });
});
