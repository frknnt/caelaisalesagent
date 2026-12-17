import { describe, expect, it, vi } from "vitest";

import {
  DeterministicTestEmbeddingProvider,
  EMBEDDING_DIMENSIONS,
  HttpEmbeddingProvider,
  createEmbeddingProvider,
} from "@/lib/knowledge/embeddings";

describe("embedding provider boundary", () => {
  it("uses a stable fixed-size provider only inside the test harness", async () => {
    const provider = createEmbeddingProvider({ CAEL_TEST_HARNESS: "enabled" });
    const [first, second] = await provider.embed([
      "refund policy",
      "refund policy",
    ]);
    expect(first).toHaveLength(EMBEDDING_DIMENSIONS);
    expect(second).toEqual(first);
  });

  it("fails closed when production configuration is missing or insecure", () => {
    expect(() => createEmbeddingProvider({})).toThrow(
      "EMBEDDING_PROVIDER_UNAVAILABLE",
    );
    expect(() =>
      createEmbeddingProvider({
        EMBEDDING_PROVIDER_URL: "http://embedding.example.test/v1",
        EMBEDDING_PROVIDER_TOKEN: "secret",
        EMBEDDING_MODEL: "model",
      }),
    ).toThrow("EMBEDDING_PROVIDER_UNAVAILABLE");
  });

  it("validates every vector returned by the server-only hook", async () => {
    const valid = Array<number>(EMBEDDING_DIMENSIONS).fill(0.1);
    const request = vi.fn(async () => Response.json({ embeddings: [valid] }));
    const provider = new HttpEmbeddingProvider(
      "https://embedding.example.test/v1",
      "secret",
      "model-384",
      request,
    );
    await expect(provider.embed(["hello"])).resolves.toEqual([valid]);
    expect(request).toHaveBeenCalledWith(
      "https://embedding.example.test/v1",
      expect.objectContaining({ method: "POST" }),
    );

    const invalid = new HttpEmbeddingProvider(
      "https://embedding.example.test/v1",
      "secret",
      "model-384",
      vi.fn(async () => Response.json({ embeddings: [[1, 2, 3]] })),
    );
    await expect(invalid.embed(["hello"])).rejects.toMatchObject({
      code: "EMBEDDING_INVALID_RESPONSE",
    });
  });

  it("keeps the deterministic provider explicitly test-only", () => {
    expect(new DeterministicTestEmbeddingProvider().model).toContain("test");
  });

  it("batches local TEI windows and preserves the end and order of long inputs", async () => {
    const sent: string[][] = [];
    const request = vi.fn(async (_url: unknown, options?: RequestInit) => {
      const { inputs } = JSON.parse(String(options?.body)) as {
        inputs: string[];
      };
      sent.push(inputs);
      expect(options?.redirect).toBe("error");
      return Response.json(
        inputs.map((part) => {
          const vector = Array<number>(384).fill(0);
          vector[part.startsWith("B") ? 1 : 0] = 1;
          return vector;
        }),
      );
    });
    const provider = new HttpEmbeddingProvider(
      "http://127.0.0.1:58380/embed",
      "token",
      "mini",
      request,
      "tei",
    );
    const vectors = await provider.embed([
      "A".repeat(120) + "B".repeat(120),
      ...Array<string>(31).fill("B"),
    ]);
    expect(sent.map((batch) => batch.length)).toEqual([32, 1]);
    expect(vectors).toHaveLength(32);
    expect(vectors[0]![0]).toBeCloseTo(Math.SQRT1_2);
    expect(vectors[0]![1]).toBeCloseTo(Math.SQRT1_2);
    expect(vectors[31]![1]).toBe(1);
  });

  it.each([
    [401, "EMBEDDING_PROVIDER_AUTH", false],
    [503, "EMBEDDING_PROVIDER_ERROR", true],
    [200, "EMBEDDING_INVALID_RESPONSE", true],
  ] as const)(
    "handles TEI status %i safely",
    async (status, code, retryable) => {
      const provider = new HttpEmbeddingProvider(
        "http://localhost/embed",
        "token",
        "mini",
        async () => new Response("private detail", { status }),
        "tei",
      );
      await expect(provider.embed(["test"])).rejects.toMatchObject({
        message: code,
        code,
        retryable,
      });
    },
  );
});
