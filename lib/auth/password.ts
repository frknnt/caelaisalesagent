/** Rules for a password the user sets (invite or reset), checked on the server. */
export const PASSWORD_MIN_LENGTH = 8;
/** bcrypt reads at most 72 bytes; a longer password would silently be cut. */
export const PASSWORD_MAX_BYTES = 72;

export type NewPasswordError = "too_short" | "too_long" | "mismatch";

export function validateNewPassword(
  password: string,
  repeat: string,
): NewPasswordError | null {
  if (password.length < PASSWORD_MIN_LENGTH) return "too_short";
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES)
    return "too_long";
  if (password !== repeat) return "mismatch";
  return null;
}

/**
 * Where to go after a sign-in link: only a path on this site. Anything else,
 * including protocol-relative `//host` and backslash tricks, goes to /app.
 */
export function safeNextPath(value: unknown): string {
  return typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.includes("\\")
    ? value
    : "/app";
}

export type LinkSession = {
  accessToken: string;
  refreshToken: string;
  type: string | null;
};

/**
 * Reads the session an e-mail link (invite, password reset) puts in the URL
 * fragment. The fragment never reaches the server; the browser sets it.
 */
export function readLinkSession(hash: string): LinkSession | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  if (!accessToken || !refreshToken) return null;
  return { accessToken, refreshToken, type: params.get("type") };
}

/** A link that signs in a user who may not have a password yet. */
export function linkNeedsPassword(type: string | null) {
  return type === "invite" || type === "recovery";
}

/** Supabase's error code in the fragment of a link that failed. */
export function readLinkError(hash: string): string | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return params.get("error_code") ?? params.get("error");
}
