import { FakeCommerceProvider } from "../../../lib/commerce/adapters/harness";
import { expect, test } from "../support";

// The ordinary build runs with the harness run-time flag set, yet the fake
// commerce provider must not exist there: even a correctly signed event
// reaches nothing.
test("standard build has no fake commerce provider", async ({ request }) => {
  const signed = FakeCommerceProvider.sign(
    {
      kind: "payment",
      event: {
        eventId: "evt_closed_0001",
        providerRef: "chk_closed_0001",
        outcome: "succeeded",
        amountMinor: 100,
        currency: "TRY",
        orderRef: "ORD-CLOSED",
        customerContact: "musteri@example.test",
      },
    },
    Math.floor(Date.now() / 1000),
  );
  const response = await request.post(
    "/api/commerce/v1/webhooks/fake/b0000000-0000-4000-8000-000000000101",
    {
      headers: { "content-type": "application/json", ...signed.headers },
      data: signed.body,
    },
  );
  expect(response.status()).toBe(404);
  expect(await response.json()).toEqual({
    error: { code: "COMMERCE_NOT_ENABLED" },
  });
});
