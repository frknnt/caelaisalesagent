import { withApiObservability } from "@/lib/observability/api-route";
import { recordCrmEvent } from "@/lib/revenue/repository";
import { parseCrmEvent } from "@/lib/revenue/validation";
import { verifyCrmWebhook, webhookSecretFor } from "@/lib/revenue/webhook";

export const dynamic = "force-dynamic";

export const POST = withApiObservability(
  "/api/crm/v1/outcomes",
  async ({ request }) => {
    const body = await request.text();
    if (Buffer.byteLength(body) > 64 * 1024)
      return Response.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    let event;
    try {
      event = parseCrmEvent(JSON.parse(body));
    } catch {
      return Response.json({ error: "CRM_EVENT_INVALID" }, { status: 400 });
    }
    const eventId = request.headers.get("x-cael-event-id") ?? "";
    const timestamp = request.headers.get("x-cael-timestamp") ?? "";
    const signature = request.headers.get("x-cael-signature") ?? "";
    const secret = webhookSecretFor(event.connectorConfigId);
    if (!secret || eventId !== event.eventId)
      return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    const verification = await verifyCrmWebhook({
      secret,
      eventId,
      timestamp,
      signature,
      body,
    });
    if (!verification.ok)
      return Response.json({ error: verification.code }, { status: 401 });
    try {
      const inserted = await recordCrmEvent(event, "crm_webhook");
      return Response.json({ status: inserted ? "inserted" : "duplicate" });
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === "40001")
        return Response.json(
          { error: "IDEMPOTENCY_CONFLICT" },
          { status: 409 },
        );
      if (code === "22023")
        return Response.json({ error: "CRM_EVENT_INVALID" }, { status: 400 });
      if (code === "42501")
        return Response.json({ error: "TENANT_DENIED" }, { status: 403 });
      throw error;
    }
  },
);
