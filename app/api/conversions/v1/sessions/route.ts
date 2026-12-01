import { NextResponse } from "next/server";

import { isConversionSurface } from "@/lib/conversion-renderer/contract";
import { openConversionSession } from "@/lib/conversion-renderer/repository";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const input = body as Record<string, unknown>;
  if (
    typeof input.schemaId !== "string" ||
    typeof input.versionId !== "string" ||
    !isConversionSurface(input.surface)
  )
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  try {
    const sessionId = await openConversionSession({
      schemaId: input.schemaId,
      versionId: input.versionId,
      surface: input.surface,
    });
    return NextResponse.json(
      { sessionId },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "form_unavailable" }, { status: 409 });
  }
}
