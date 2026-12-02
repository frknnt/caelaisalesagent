import { NextResponse } from "next/server";

import {
  createResultShare,
  getResult,
  recordDelivery,
} from "@/lib/instant-results/repository";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONSENT_VERSION = "instant-result-email-v1";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ resultId: string }> },
) {
  const { resultId } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const input = body as Record<string, unknown>;
  const recipient =
    typeof input.recipient === "string"
      ? input.recipient.trim().toLowerCase()
      : "";
  if (
    typeof input.sessionId !== "string" ||
    input.consent !== true ||
    !emailPattern.test(recipient) ||
    recipient.length > 254
  )
    return NextResponse.json(
      { error: "email_consent_required" },
      { status: 422 },
    );
  const result = await getResult(resultId);
  if (!result || result.sessionId !== input.sessionId)
    return NextResponse.json({ error: "result_not_found" }, { status: 404 });
  const share = await createResultShare(resultId);
  if (!share)
    return NextResponse.json({ error: "email_failed" }, { status: 409 });
  const consentedAt = new Date().toISOString();
  await recordDelivery(resultId, "email", {
    recipient,
    consentedAt,
    textVersion: CONSENT_VERSION,
  });
  const shareUrl = new URL(`/r/${share.token}`, request.url).toString();
  const subject = encodeURIComponent(result.title);
  const text = encodeURIComponent(
    `Here is the result you requested:\n\n${shareUrl}\n\n${result.disclaimer}`,
  );
  return NextResponse.json(
    {
      mailto: `mailto:${encodeURIComponent(recipient)}?subject=${subject}&body=${text}`,
      consent: {
        purpose: "requested_result_email",
        textVersion: CONSENT_VERSION,
        timestamp: consentedAt,
        source: "instant_result",
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
