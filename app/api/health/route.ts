import { NextResponse } from "next/server";

import { readRuntimeConfig } from "@/lib/env";
import { readOperationsConfig } from "@/lib/operations/config";

export const dynamic = "force-dynamic";

export function GET() {
  const mode = process.env.NODE_ENV;
  const config = readRuntimeConfig(process.env, mode);

  if (!config.ok) {
    return NextResponse.json(
      {
        status: "misconfigured",
        code: config.error.code,
        message: config.error.message,
      },
      { status: config.status },
    );
  }

  const operations = readOperationsConfig(process.env);
  if (!operations.ok) {
    return NextResponse.json(
      { status: "misconfigured", code: operations.code },
      { status: 503 },
    );
  }

  return NextResponse.json({
    status: "ok",
    environment: operations.value.environment,
  });
}
