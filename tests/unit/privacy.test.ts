import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { completeErasure } from "@/lib/privacy/erasure";
import {
  createExportToken,
  exportLinkExpiry,
  hashExportToken,
  isExportToken,
} from "@/lib/privacy/export-token";
import { dailyRetentionRunKey } from "@/lib/privacy/retention";
import { privacyErrorMessage, toCountMap } from "@/lib/privacy/types";

describe("export download tokens", () => {
  it("creates a 256-bit token whose stored hash matches the database check", () => {
    const { token, tokenHash } = createExportToken();
    expect(isExportToken(token)).toBe(true);
    expect(tokenHash).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(tokenHash).not.toBe(token);
    expect(hashExportToken(token)).toBe(tokenHash);
    expect(createExportToken().token).not.toBe(token);
  });

  it("rejects malformed tokens before any database lookup", () => {
    expect(isExportToken("short")).toBe(false);
    expect(isExportToken(`${"a".repeat(42)}=`)).toBe(false);
    expect(isExportToken("../".repeat(15))).toBe(false);
  });

  it("caps a download link at seven days", () => {
    const now = new Date("2026-12-05T00:00:00.000Z");
    expect(exportLinkExpiry(7, now).toISOString()).toBe(
      "2026-12-12T00:00:00.000Z",
    );
    expect(() => exportLinkExpiry(8, now)).toThrow("INVALID_EXPORT_LINK_DAYS");
    expect(() => exportLinkExpiry(0, now)).toThrow("INVALID_EXPORT_LINK_DAYS");
  });
});

describe("erasure orchestration", () => {
  it("removes every stored file in batches before erasing database rows", async () => {
    const order: string[] = [];
    const objects = Array.from({ length: 101 }, (_, index) => ({
      bucket_id: "conversion-uploads",
      name: `org/site/session/${index}.pdf`,
    }));
    const removeObjects = vi.fn(async (_bucket: string, paths: string[]) => {
      order.push(`remove:${paths.length}`);
    });
    const outcome = await completeErasure("request", {
      listObjects: async () => objects,
      removeObjects,
      complete: async () => {
        order.push("complete");
        return { conversations: 1, replayed: false, ignored: "text" };
      },
    });
    expect(order).toEqual(["remove:100", "remove:1", "complete"]);
    expect(outcome).toEqual({
      files: 101,
      result: { conversations: 1, replayed: false },
    });
  });

  it("fails closed: a storage error leaves the database untouched", async () => {
    const complete = vi.fn();
    await expect(
      completeErasure("request", {
        listObjects: async () => [{ bucket_id: "b", name: "x" }],
        removeObjects: async () => {
          throw new Error("storage_objects_remaining");
        },
        complete,
      }),
    ).rejects.toThrow("storage_objects_remaining");
    expect(complete).not.toHaveBeenCalled();
  });
});

describe("retention and error mapping", () => {
  it("derives one idempotent run key per UTC day", () => {
    const key = dailyRetentionRunKey(new Date("2026-12-05T23:59:59.000Z"));
    expect(key).toBe("daily:2026-12-05");
    expect(key).toMatch(/^[a-z][a-z0-9_.:-]{2,63}$/);
  });

  it("maps database refusals to messages without echoing input", () => {
    expect(
      privacyErrorMessage({ message: "privacy_officer_required" }),
    ).toMatch(/sahipler ve yöneticiler/);
    expect(privacyErrorMessage({ code: "23505", message: "dup" })).toMatch(
      /zaten var/,
    );
    expect(
      privacyErrorMessage({ message: "ali@example.com violates something" }),
    ).not.toContain("ali@example.com");
    expect(toCountMap(["x"])).toEqual({});
  });
});

describe("log hygiene", () => {
  const roots = ["app", "lib", "components"];
  const files = (directory: string): string[] =>
    readdirSync(directory).flatMap((entry) => {
      const path = join(directory, entry);
      if (statSync(path).isDirectory()) return files(path);
      return /\.(ts|tsx)$/.test(entry) ? [path] : [];
    });

  it("routes all runtime logging through the redacting logger", () => {
    const offenders = roots
      .flatMap(files)
      .filter(
        (path) => !path.replaceAll("\\", "/").startsWith("lib/observability/"),
      )
      .flatMap((path) =>
        readFileSync(path, "utf8")
          .split("\n")
          .map((line, index) => ({ path, line, index }))
          .filter(({ line }) =>
            /console\.(log|info|debug|warn|error)\(/.test(line),
          ),
      )
      // The inbox boundary logs only Next's opaque error digest.
      .filter(
        ({ line }) =>
          !/console\.error\("inbox\.render_failed", error\.digest \?\? "unknown"\)/.test(
            line,
          ),
      )
      .map(({ path, index }) => `${path}:${index + 1}`);
    expect(offenders).toEqual([]);
  });

  it("never logs privacy tokens or contact details from the privacy layer", () => {
    for (const path of files("lib/privacy")) {
      const source = readFileSync(path, "utf8");
      expect(source).not.toMatch(/logger\.|console\./);
    }
  });
});
