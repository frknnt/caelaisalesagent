import { verifyWebhookSignature } from "@/lib/connectors/runtime/signature";

export function webhookSecretFor(connectorConfigId: string) {
  const raw = process.env.CRM_WEBHOOK_SECRETS;
  if (!raw) return null;
  try {
    const secrets = JSON.parse(raw) as Record<string, unknown>;
    const secret = secrets[connectorConfigId];
    return typeof secret === "string" && secret.length >= 32 ? secret : null;
  } catch {
    return null;
  }
}

export async function verifyCrmWebhook(input: {
  secret: string;
  eventId: string;
  timestamp: string;
  signature: string;
  body: string;
  now?: Date;
}) {
  return verifyWebhookSignature({
    ...input,
    replayStore: { claim: () => true },
  });
}
