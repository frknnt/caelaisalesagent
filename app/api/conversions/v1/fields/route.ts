import { NextResponse } from "next/server";

import {
  applyVisitorFieldAction,
  loadSessionFields,
  publicState,
} from "@/lib/conversion-state/repository";

export const dynamic = "force-dynamic";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const headers = { "Cache-Control": "no-store" };

/** GET: the field states of an open form session (the session id is its key). */
export async function GET(request: Request) {
  const sessionId = new URL(request.url).searchParams.get("sessionId") ?? "";
  if (!uuidPattern.test(sessionId))
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  try {
    const context = await loadSessionFields(sessionId);
    if (!context || context.status !== "open")
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json(publicState(context), { headers });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 500 });
  }
}

/** POST: set a value, dismiss a suggestion, or confirm a critical value. */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const { sessionId, fieldId, action, value } = body ?? {};
  if (
    typeof sessionId !== "string" ||
    !uuidPattern.test(sessionId) ||
    typeof fieldId !== "string" ||
    (action !== "set" && action !== "reject" && action !== "confirm")
  )
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  try {
    const result = await applyVisitorFieldAction(
      sessionId,
      action === "reject" ? { action, fieldId } : { action, fieldId, value },
    );
    if (!result.ok)
      return NextResponse.json(
        { error: result.error },
        { status: result.status },
      );
    return NextResponse.json(publicState(result.context), { headers });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 500 });
  }
}
