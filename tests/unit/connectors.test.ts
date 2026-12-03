import { describe, expect, it, vi } from "vitest";

import { deliverConnectorJob } from "@/lib/connectors/runtime/client";
import { mapPayload } from "@/lib/connectors/runtime/mapping";
import {
  signedWebhookHeaders,
  verifyWebhookSignature,
} from "@/lib/connectors/runtime/signature";
import { ConnectorFailure } from "@/lib/connectors/runtime/types";

const job = {
  id: "a0000000-0000-4000-8000-000000000001",
  organizationId: "a0000000-0000-4000-8000-000000000002",
  connectorConfigId: "a0000000-0000-4000-8000-000000000003",
  qualificationId: "a0000000-0000-4000-8000-000000000004",
  operation: "crm_upsert" as const,
  idempotencyKey: "qualification:connector",
  payload: {
    lead: { email: "lead@example.test" },
    dossier: { need: "Replace manual quoting" },
    source: "pricing-page",
  },
  payloadHash: "a".repeat(64),
  attemptCount: 1,
  maxAttempts: 5,
};

describe("P2.7 connector contracts", () => {
  it("maps only configured structural fields", () => {
    expect(
      mapPayload(job.payload, {
        fields: {
          email: "lead.email",
          need: "dossier.need",
          source: "source",
        },
        required: ["email", "need"],
      }),
    ).toEqual({
      email: "lead@example.test",
      need: "Replace manual quoting",
      source: "pricing-page",
    });
  });

  it("fails closed when a required mapping value is missing", () => {
    expect(() =>
      mapPayload(job.payload, {
        fields: { budget: "dossier.budget" },
        required: ["budget"],
      }),
    ).toThrowError(expect.objectContaining({ code: "MAPPING_FAILED" }));
  });

  it("verifies signature once and rejects replay", async () => {
    const now = new Date("2026-12-02T18:00:00.000Z");
    const body = JSON.stringify({ event: "lead.routed.v1" });
    const headers = signedWebhookHeaders("s".repeat(32), "event-1", body, now);
    const seen = new Set<string>();
    const replayStore = {
      claim: (id: string) => !seen.has(id) && Boolean(seen.add(id)),
    };
    const input = {
      secret: "s".repeat(32),
      eventId: headers["x-cael-event-id"],
      timestamp: headers["x-cael-timestamp"],
      signature: headers["x-cael-signature"],
      body,
      replayStore,
      now,
    };
    await expect(verifyWebhookSignature(input)).resolves.toEqual({ ok: true });
    await expect(verifyWebhookSignature(input)).resolves.toEqual({
      ok: false,
      code: "WEBHOOK_REPLAY",
    });
  });

  it("rejects invalid and expired webhook signatures", async () => {
    const replayStore = { claim: () => true };
    await expect(
      verifyWebhookSignature({
        secret: "s".repeat(32),
        eventId: "event-1",
        timestamp: "1",
        signature: "v1=bad",
        body: "{}",
        replayStore,
        now: new Date("2026-12-02T18:00:00.000Z"),
      }),
    ).resolves.toEqual({ ok: false, code: "WEBHOOK_EXPIRED" });

    const now = new Date("2026-12-02T18:00:00.000Z");
    const headers = signedWebhookHeaders("s".repeat(32), "event-1", "{}", now);
    await expect(
      verifyWebhookSignature({
        secret: "x".repeat(32),
        eventId: "event-1",
        timestamp: headers["x-cael-timestamp"],
        signature: headers["x-cael-signature"],
        body: "{}",
        replayStore,
        now,
      }),
    ).resolves.toEqual({
      ok: false,
      code: "WEBHOOK_SIGNATURE_INVALID",
    });
  });

  it("rejects an expired connector token before network side effects", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await expect(
      deliverConnectorJob(
        {
          id: job.connectorConfigId,
          organizationId: job.organizationId,
          kind: "generic_crm",
          endpointUrl: "https://crm.example.test/",
          mapping: { fields: { email: "lead.email" }, required: ["email"] },
          tokenExpiresAt: "2020-01-01T00:00:00.000Z",
          secret: "s".repeat(32),
        },
        job,
      ),
    ).rejects.toEqual(
      expect.objectContaining<Partial<ConnectorFailure>>({
        code: "EXPIRED_TOKEN",
        retryable: false,
      }),
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
