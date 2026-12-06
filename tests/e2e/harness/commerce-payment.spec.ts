import { createHash, randomUUID } from "node:crypto";

import { createClient } from "@supabase/supabase-js";

import type { Database } from "../../../db/database.types";

import { serverUrl } from "../../../scripts/e2e-environment.mjs";
import { FakeCommerceProvider } from "../../../lib/commerce/adapters/harness";
import { expect, localDatabase, seedPassword, test } from "../support";

// P6.2 payment side effects through the real route and database: only a
// signed provider event marks a confirmed checkout paid, once. The provider
// is the harness fake (no real payment account); the site is tenant B's seed
// site, the only harness site that sells.
const app = serverUrl("harness");
const tenantB = "b0000000-0000-4000-8000-000000000001";
const siteB = "b0000000-0000-4000-8000-000000000101";
const siteA = "a0000000-0000-4000-8000-000000000101";
const suffix = randomUUID().replace(/-/g, "").slice(0, 12);
const providerRef = `chk_e2e_${suffix}`;
const orderRef = `ORD-${suffix}`;

async function confirmedCheckout() {
  const owner = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  expect(
    (
      await owner.auth.signInWithPassword({
        email: "owner-b@example.test",
        password: seedPassword,
      })
    ).error,
  ).toBeNull();
  const key = await owner.rpc("create_site_key", {
    p_site_id: siteB,
    p_environment: "production",
    p_expires_at: null as unknown as string,
  });
  expect(key.error).toBeNull();
  const database = localDatabase();
  const opened = await database.rpc("create_widget_session", {
    p_site_key_id: key.data?.id ?? "",
    p_hostname: "tenant-b.example.test",
    p_origin: "https://tenant-b.example.test",
    p_bootstrap_id: randomUUID(),
    p_client_hash: createHash("sha256").update(randomUUID()).digest("hex"),
    p_ttl_seconds: 1800,
  });
  expect(opened.data?.[0]?.outcome).toBe("allowed");
  const sessionId = opened.data?.[0]?.session_id ?? "";
  const quoteHash = "a".repeat(64);
  const created = await database.rpc("commerce_create_checkout", {
    p_organization_id: tenantB,
    p_site_id: siteB,
    p_widget_session_id: sessionId,
    p_provider: "fake",
    p_idempotency_key: `e2e-${suffix}:cart`,
    p_currency: "TRY",
    p_lines: [
      {
        sku: "KAHVE-ETIYOPYA",
        name: "Etiyopya",
        quantity: 2,
        unitPriceMinor: 32950,
      },
    ],
    p_quote_hash: quoteHash,
  });
  expect(created.error).toBeNull();
  const confirmed = await database.rpc("commerce_confirm_checkout", {
    p_organization_id: tenantB,
    p_checkout_id: created.data!,
    p_widget_session_id: sessionId,
    p_quote_hash: quoteHash,
    p_provider_ref: providerRef,
    p_redirect_url: `https://pay.fake-commerce.test/checkout/${providerRef}`,
  });
  expect(confirmed.error).toBeNull();
  return created.data!;
}

const paymentEvent = (amountMinor: number) => ({
  kind: "payment" as const,
  event: {
    eventId: `evt_${suffix}`,
    providerRef,
    outcome: "succeeded" as const,
    amountMinor,
    currency: "TRY",
    orderRef,
    customerContact: "musteri@example.test",
  },
});

function post(
  request: import("@playwright/test").APIRequestContext,
  site: string,
  signed: { body: string; headers: Record<string, string> },
) {
  return request.post(`${app}/api/commerce/v1/webhooks/fake/${site}`, {
    headers: { "content-type": "application/json", ...signed.headers },
    data: signed.body,
  });
}

test("a signed provider event is the only way to paid, and a replay changes nothing", async ({
  request,
}) => {
  const checkoutId = await confirmedCheckout();
  const now = () => Math.floor(Date.now() / 1000);
  const database = localDatabase();

  const forged = FakeCommerceProvider.sign(
    paymentEvent(65900),
    now(),
    "not-the-secret",
  );
  expect((await post(request, siteB, forged)).status()).toBe(401);
  const stale = FakeCommerceProvider.sign(paymentEvent(65900), now() - 3600);
  expect((await post(request, siteB, stale)).status()).toBe(401);
  const unsigned = await request.post(
    `${app}/api/commerce/v1/webhooks/fake/${siteB}`,
    { data: paymentEvent(65900) },
  );
  expect(unsigned.status()).toBe(401);
  // A site that does not sell has no webhook at all.
  const valid = FakeCommerceProvider.sign(paymentEvent(65900), now());
  expect((await post(request, siteA, valid)).status()).toBe(404);

  const checkout = () =>
    database
      .from("commerce_checkouts")
      .select("status, paid_at")
      .eq("id", checkoutId)
      .single();
  expect((await checkout()).data?.status).toBe("redirected");

  const first = await post(request, siteB, valid);
  expect(first.status()).toBe(200);
  expect(await first.json()).toEqual({ received: true, applied: "paid" });
  const replay = await post(
    request,
    siteB,
    FakeCommerceProvider.sign(paymentEvent(65900), now()),
  );
  expect(await replay.json()).toEqual({ received: true, applied: "paid" });

  expect((await checkout()).data?.status).toBe("paid");
  const orders = await database
    .from("commerce_orders")
    .select("status, total_minor, customer_contact_hash")
    .eq("order_ref", orderRef);
  expect(orders.data).toHaveLength(1);
  expect(orders.data![0]).toMatchObject({ status: "paid", total_minor: 65900 });
  // The contact is stored only as a tenant-scoped hash.
  expect(orders.data![0]!.customer_contact_hash).toMatch(/^[0-9a-f]{64}$/);
  const events = await database
    .from("commerce_payment_events")
    .select("applied")
    .eq("checkout_id", checkoutId);
  expect(events.data).toEqual([{ applied: "paid" }]);

  const shipped = FakeCommerceProvider.sign(
    {
      kind: "order_status",
      event: { eventId: `evs_${suffix}`, orderRef, status: "shipped" },
    },
    now(),
  );
  expect((await post(request, siteB, shipped)).status()).toBe(200);
  const after = await database
    .from("commerce_orders")
    .select("status")
    .eq("order_ref", orderRef)
    .single();
  expect(after.data?.status).toBe("shipped");
});
