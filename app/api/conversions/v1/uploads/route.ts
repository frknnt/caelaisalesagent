import { NextResponse } from "next/server";

import { uploadConversionFile } from "@/lib/conversion-renderer/repository";

export async function POST(request: Request) {
  let data: FormData;
  try {
    data = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid_upload" }, { status: 400 });
  }
  const sessionId = data.get("sessionId");
  const fieldId = data.get("fieldId");
  const file = data.get("file");
  if (
    typeof sessionId !== "string" ||
    typeof fieldId !== "string" ||
    !(file instanceof File)
  )
    return NextResponse.json({ error: "invalid_upload" }, { status: 400 });
  try {
    const descriptor = await uploadConversionFile({ sessionId, fieldId, file });
    if (!descriptor)
      return NextResponse.json({ error: "file_not_allowed" }, { status: 422 });
    return NextResponse.json(descriptor, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ error: "upload_failed" }, { status: 500 });
  }
}
