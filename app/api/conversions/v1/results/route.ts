import { NextResponse } from "next/server";

import { UnsafeResultInputError } from "@/lib/instant-results/generator";
import { createResultForSession } from "@/lib/instant-results/repository";

const keyPattern = /^[a-z0-9][a-z0-9_-]{1,63}$/;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const input = body as Record<string, unknown>;
  if (
    typeof input.sessionId !== "string" ||
    typeof input.templateKey !== "string" ||
    !keyPattern.test(input.templateKey)
  )
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  try {
    const result = await createResultForSession({
      sessionId: input.sessionId,
      templateKey: input.templateKey,
      ...(input.inputs && typeof input.inputs === "object"
        ? { inputs: input.inputs }
        : {}),
    });
    if (!result)
      return NextResponse.json(
        { error: "result_unavailable" },
        { status: 404 },
      );
    return NextResponse.json(
      { result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof UnsafeResultInputError)
      return NextResponse.json(
        {
          error: "unsafe_claim_blocked",
          message:
            "This result cannot provide personalized health, legal, or financial advice. Please contact a qualified professional.",
        },
        { status: 422 },
      );
    return NextResponse.json({ error: "result_failed" }, { status: 500 });
  }
}
