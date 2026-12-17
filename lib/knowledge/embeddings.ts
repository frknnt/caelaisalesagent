import { createHash } from "node:crypto";

import { IngestionError, type EmbeddingProvider } from "./types";

export const EMBEDDING_DIMENSIONS = 384;

function assertEmbedding(value: unknown): number[] {
  if (
    !Array.isArray(value) ||
    value.length !== EMBEDDING_DIMENSIONS ||
    value.some((item) => typeof item !== "number" || !Number.isFinite(item))
  ) {
    throw new IngestionError("EMBEDDING_INVALID_RESPONSE", true);
  }
  return value;
}

export class HttpEmbeddingProvider implements EmbeddingProvider {
  constructor(
    private readonly endpoint: string,
    private readonly token: string,
    public readonly model: string,
    private readonly request: typeof fetch = fetch,
    private readonly format: "hook" | "tei" = "hook",
  ) {}

  async embed(inputs: string[]) {
    if (inputs.length === 0) return [];
    const signal = AbortSignal.timeout(20_000);
    if (this.format === "hook") return this.batch(inputs, signal);
    // MiniLM has a 128-token window. Include the tail of long chunks instead
    // of silently truncating it. Keep one pooled vector per original chunk.
    const parts = inputs.map(
      (input) => input.match(/[\s\S]{1,120}/gu) ?? [input],
    );
    const windows = parts.flat();
    const vectors: number[][] = [];
    for (let start = 0; start < windows.length; start += 32) {
      vectors.push(
        ...(await this.batch(windows.slice(start, start + 32), signal)),
      );
    }
    let offset = 0;
    return parts.map((group) => {
      if (group.length === 1) return vectors[offset++]!;
      const pooled = Array<number>(EMBEDDING_DIMENSIONS).fill(0);
      for (const part of group) {
        const vector = vectors[offset++]!;
        for (let i = 0; i < pooled.length; i++)
          pooled[i] = pooled[i]! + part.length * vector[i]!;
      }
      const norm = Math.hypot(...pooled);
      if (!norm) throw new IngestionError("EMBEDDING_INVALID_RESPONSE", true);
      return assertEmbedding(pooled.map((value) => value / norm));
    });
  }

  private async batch(inputs: string[], signal: AbortSignal) {
    const response = await this.request(this.endpoint, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: {
        authorization: `Bearer ${this.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(
        this.format === "tei"
          ? { inputs }
          : {
              model: this.model,
              dimensions: EMBEDDING_DIMENSIONS,
              input: inputs,
            },
      ),
      signal,
    }).catch(() => {
      throw new IngestionError("EMBEDDING_PROVIDER_ERROR", true);
    });
    if (response.status === 401 || response.status === 403)
      throw new IngestionError("EMBEDDING_PROVIDER_AUTH", false);
    if (!response.ok)
      throw new IngestionError("EMBEDDING_PROVIDER_ERROR", true);
    const result: unknown = await response.json().catch(() => null);
    const vectors =
      this.format === "tei"
        ? result
        : result && typeof result === "object" && "embeddings" in result
          ? result.embeddings
          : null;
    if (!Array.isArray(vectors) || vectors.length !== inputs.length) {
      throw new IngestionError("EMBEDDING_INVALID_RESPONSE", true);
    }
    return vectors.map(assertEmbedding);
  }
}

/** Test-only local provider. Production must configure the server-side hook. */
export class DeterministicTestEmbeddingProvider implements EmbeddingProvider {
  readonly model = "cael-test-hash-384-v1";

  async embed(inputs: string[]) {
    return inputs.map((input) => {
      const vector = Array<number>(EMBEDDING_DIMENSIONS).fill(0);
      const tokens =
        input.toLocaleLowerCase("tr").match(/[\p{L}\p{N}]+/gu) ?? [];
      for (const token of tokens) {
        const digest = createHash("sha256").update(token).digest();
        const index = digest.readUInt16BE(0) % EMBEDDING_DIMENSIONS;
        vector[index] = (vector[index] ?? 0) + (digest[2]! % 2 === 0 ? 1 : -1);
      }
      const norm = Math.hypot(...vector) || 1;
      return vector.map((value) => value / norm);
    });
  }
}

export function createEmbeddingProvider(
  env: Readonly<Record<string, string | undefined>> = process.env,
): EmbeddingProvider {
  if (env.CAEL_TEST_HARNESS === "enabled" && !env.EMBEDDING_PROVIDER_FORMAT)
    return new DeterministicTestEmbeddingProvider();
  const endpoint = env.EMBEDDING_PROVIDER_URL?.trim();
  const token = env.EMBEDDING_PROVIDER_TOKEN?.trim();
  const model = env.EMBEDDING_MODEL?.trim();
  const format = env.EMBEDDING_PROVIDER_FORMAT?.trim() || "hook";
  if (!endpoint || !token || !model || (format !== "tei" && format !== "hook"))
    throw new IngestionError("EMBEDDING_PROVIDER_UNAVAILABLE", false);
  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    throw new IngestionError("EMBEDDING_PROVIDER_UNAVAILABLE", false);
  }
  const local = ["localhost", "127.0.0.1"].includes(parsed.hostname);
  if (
    parsed.username ||
    parsed.password ||
    (parsed.protocol !== "https:" && !(local && parsed.protocol === "http:"))
  )
    throw new IngestionError("EMBEDDING_PROVIDER_UNAVAILABLE", false);
  return new HttpEmbeddingProvider(
    parsed.toString(),
    token,
    model,
    fetch,
    format,
  );
}
