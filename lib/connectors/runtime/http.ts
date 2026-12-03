import { ConnectorFailure } from "./types";

const privateLiteral =
  /^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$)/i;

export function validateConnectorEndpoint(raw: string, allowLoopback: boolean) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ConnectorFailure("INVALID_ENDPOINT", false);
  }
  if (url.username || url.password || url.hash)
    throw new ConnectorFailure("INVALID_ENDPOINT", false);
  if (url.protocol === "https:" && !privateLiteral.test(url.hostname))
    return url;
  if (
    allowLoopback &&
    url.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(url.hostname)
  )
    return url;
  throw new ConnectorFailure("INVALID_ENDPOINT", false);
}

function failure(status: number) {
  if (status === 401 || status === 403)
    return new ConnectorFailure("AUTH_REJECTED", false, status);
  if (status === 408 || status === 429)
    return new ConnectorFailure(
      status === 429 ? "RATE_LIMITED" : "TIMEOUT",
      true,
      status,
    );
  return new ConnectorFailure(
    status >= 500 ? "UNAVAILABLE" : "REMOTE_REJECTED",
    status >= 500,
    status,
  );
}

export async function connectorFetch(
  url: URL,
  init: RequestInit,
  timeoutMs = 8_000,
): Promise<{ status: number; data: unknown }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...init,
      redirect: "error",
      signal: controller.signal,
    });
    if (!response.ok) throw failure(response.status);
    const type = response.headers.get("content-type") ?? "";
    if (!type.includes("application/json"))
      throw new ConnectorFailure("INVALID_RESPONSE", false, response.status);
    return { status: response.status, data: await response.json() };
  } catch (error) {
    if (error instanceof ConnectorFailure) throw error;
    if (error instanceof Error && error.name === "AbortError")
      throw new ConnectorFailure("TIMEOUT", true);
    throw new ConnectorFailure("UNAVAILABLE", true);
  } finally {
    clearTimeout(timeout);
  }
}

export type ConnectorFetch = typeof connectorFetch;
