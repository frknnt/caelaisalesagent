import { createHash, createHmac } from "node:crypto";

const secrets = {
  crm: "crm-pilot-secret-2026-connector",
  calendar: "calendar-pilot-secret-2026-connector",
  webhook: "webhook-pilot-secret-2026-connector",
};
const shared = globalThis as typeof globalThis & {
  __caelConnectorFixture?: {
    contacts: Map<string, string>;
    deliveries: Map<string, string>;
    bookings: Map<string, string>;
  };
};
const state = (shared.__caelConnectorFixture ??= {
  contacts: new Map(),
  deliveries: new Map(),
  bookings: new Map(),
});
const pathOf = async (context: { params: Promise<{ parts: string[] }> }) =>
  (await context.params).parts.join("/");
const authorized = (request: Request, secret: string) =>
  request.headers.get("authorization") === `Bearer ${secret}`;
const stableId = (prefix: string, value: string) =>
  `${prefix}-${createHash("sha256").update(value).digest("hex").slice(0, 16)}`;

export async function GET(
  request: Request,
  context: { params: Promise<{ parts: string[] }> },
) {
  const path = await pathOf(context);
  if (path === "control/state")
    return Response.json({
      contacts: state.contacts.size,
      deliveries: state.deliveries.size,
      bookings: state.bookings.size,
    });
  if (path === "calendar/slots") {
    if (!authorized(request, secrets.calendar))
      return Response.json({ error: "auth" }, { status: 401 });
    const qualificationId = new URL(request.url).searchParams.get(
      "qualificationId",
    );
    if (!qualificationId)
      return Response.json(
        { error: "qualification_required" },
        { status: 422 },
      );
    return Response.json({
      slots: [
        {
          id: stableId("pilot-slot", qualificationId),
          startsAt: new Date(Date.now() + 86_400_000).toISOString(),
          label: "Tomorrow · 10:00",
        },
      ],
    });
  }
  return Response.json({ error: "not_found" }, { status: 404 });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ parts: string[] }> },
) {
  const path = await pathOf(context);
  if (path === "control/reset") {
    state.contacts.clear();
    state.deliveries.clear();
    state.bookings.clear();
    return Response.json({ ok: true });
  }
  if (path === "crm/contacts/upsert") {
    if (!authorized(request, secrets.crm))
      return Response.json({ error: "auth" }, { status: 401 });
    const body = (await request.json()) as Record<string, unknown>;
    if (typeof body.email !== "string" || !body.email)
      return Response.json({ error: "email_required" }, { status: 422 });
    const key = body.email.trim().toLowerCase();
    const id = state.contacts.get(key) ?? stableId("crm-contact", key);
    state.contacts.set(key, id);
    return Response.json({ externalId: id });
  }
  if (path === "webhook") {
    const body = await request.text();
    const eventId = request.headers.get("x-cael-event-id") ?? "";
    const timestamp = request.headers.get("x-cael-timestamp") ?? "";
    const signature = request.headers.get("x-cael-signature") ?? "";
    const expected = `v1=${createHmac("sha256", secrets.webhook)
      .update(`${timestamp}.${eventId}.${body}`)
      .digest("hex")}`;
    if (!eventId || signature !== expected)
      return Response.json({ error: "signature" }, { status: 401 });
    const id = state.deliveries.get(eventId) ?? stableId("delivery", eventId);
    state.deliveries.set(eventId, id);
    return Response.json({ deliveryId: id });
  }
  if (path === "calendar/bookings") {
    if (!authorized(request, secrets.calendar))
      return Response.json({ error: "auth" }, { status: 401 });
    const body = (await request.json()) as Record<string, unknown>;
    if (
      typeof body.slotId !== "string" ||
      !body.slotId.startsWith("pilot-slot-")
    )
      return Response.json({ error: "slot_unavailable" }, { status: 409 });
    const key = request.headers.get("idempotency-key") ?? "";
    const id = state.bookings.get(key) ?? stableId("booking", key);
    state.bookings.set(key, id);
    return Response.json({ bookingId: id }, { status: 201 });
  }
  return Response.json({ error: "not_found" }, { status: 404 });
}
