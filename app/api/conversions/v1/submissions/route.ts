import { NextResponse } from "next/server";

import { validateAndCompleteConversion } from "@/lib/conversion-renderer/repository";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { errors: { _form: "Invalid submission." } },
      { status: 400 },
    );
  }
  const input = body as Record<string, unknown>;
  if (typeof input.sessionId !== "string" || !("answers" in input))
    return NextResponse.json(
      { errors: { _form: "Invalid submission." } },
      { status: 400 },
    );
  try {
    const result = await validateAndCompleteConversion({
      sessionId: input.sessionId,
      payload: input.answers,
      acceptedAt: new Date().toISOString(),
    });
    if (!result.ok)
      return NextResponse.json(
        { errors: result.errors },
        { status: result.status },
      );
    return NextResponse.json(
      { ok: true, surface: result.surface },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { errors: { _form: "Submission failed. Please try again." } },
      { status: 500 },
    );
  }
}
