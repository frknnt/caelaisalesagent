import { NextResponse } from "next/server";

import { createResultShare, getResult } from "@/lib/instant-results/repository";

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
  const sessionId = (body as Record<string, unknown>).sessionId;
  const result = await getResult(resultId);
  if (
    !result ||
    typeof sessionId !== "string" ||
    result.sessionId !== sessionId
  )
    return NextResponse.json({ error: "result_not_found" }, { status: 404 });
  const share = await createResultShare(resultId);
  if (!share)
    return NextResponse.json({ error: "share_failed" }, { status: 409 });
  const url = new URL(`/r/${share.token}`, request.url).toString();
  return NextResponse.json(
    { url, expiresAt: share.expiresAt },
    { headers: { "Cache-Control": "no-store" } },
  );
}
