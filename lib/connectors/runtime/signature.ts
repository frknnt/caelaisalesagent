import { createHmac, timingSafeEqual } from "node:crypto";

const signatureFor = (
  secret: string,
  timestamp: string,
  eventId: string,
  body: string,
) =>
  createHmac("sha256", secret)
    .update(`${timestamp}.${eventId}.${body}`)
    .digest("hex");

export function signedWebhookHeaders(
  secret: string,
  eventId: string,
  body: string,
  now = new Date(),
) {
  const timestamp = Math.floor(now.getTime() / 1000).toString();
  return {
    "x-cael-event-id": eventId,
    "x-cael-timestamp": timestamp,
    "x-cael-signature": `v1=${signatureFor(secret, timestamp, eventId, body)}`,
  };
}

export interface ReplayStore {
  claim(eventId: string): boolean | Promise<boolean>;
}

export async function verifyWebhookSignature({
  secret,
  eventId,
  timestamp,
  body,
  signature,
  replayStore,
  now = new Date(),
  toleranceSeconds = 300,
}: {
  secret: string;
  eventId: string;
  timestamp: string;
  body: string;
  signature: string;
  replayStore: ReplayStore;
  now?: Date;
  toleranceSeconds?: number;
}) {
  const seconds = Number(timestamp);
  if (
    !Number.isSafeInteger(seconds) ||
    Math.abs(Math.floor(now.getTime() / 1000) - seconds) > toleranceSeconds
  )
    return { ok: false as const, code: "WEBHOOK_EXPIRED" as const };
  const expected = `v1=${signatureFor(secret, timestamp, eventId, body)}`;
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right))
    return { ok: false as const, code: "WEBHOOK_SIGNATURE_INVALID" as const };
  if (!(await replayStore.claim(eventId)))
    return { ok: false as const, code: "WEBHOOK_REPLAY" as const };
  return { ok: true as const };
}
