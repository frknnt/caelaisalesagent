import { createHash, randomBytes } from "node:crypto";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
export const EXPORT_LINK_MAX_DAYS = 7;

/** A 256-bit download token. Only its SHA-256 hash is stored in the database. */
export function createExportToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashExportToken(token) };
}

export function hashExportToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("base64url");
}

export function isExportToken(value: string) {
  return TOKEN_PATTERN.test(value);
}

export function exportLinkExpiry(days: number, now = new Date()) {
  if (!Number.isInteger(days) || days < 1 || days > EXPORT_LINK_MAX_DAYS)
    throw new Error("INVALID_EXPORT_LINK_DAYS");
  return new Date(now.getTime() + days * 86_400_000);
}
