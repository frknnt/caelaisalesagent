import { NextResponse, type NextRequest } from "next/server";

import { copyAuthState } from "@/lib/supabase/proxy";

/** Cookie that keeps the assistant chosen on the /app list. */
export const SELECTED_SITE_COOKIE = "cael_site";

/** Pages that work on one assistant and read it from `?site=`. */
const ASSISTANT_PAGES = [
  "/app/agent",
  "/app/appearance",
  "/app/live-chat",
  "/app/memory",
  "/app/knowledge",
  "/app/flows",
  "/app/conversions",
  "/app/improvements",
  "/app/experiments",
  "/app/danger-zone",
  "/app/deploy",
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isAssistantPage(path: string) {
  return ASSISTANT_PAGES.some(
    (page) => path === page || path.startsWith(`${page}/`),
  );
}

/**
 * Remembers `?site=` and adds it to assistant pages opened without it, so the
 * chosen assistant stays fixed while moving between the panel's tabs. The page
 * still checks the id against the organization's own sites.
 */
export function keepSelectedSite(request: NextRequest, response: NextResponse) {
  if (request.method !== "GET" || response.headers.get("location")) {
    return response;
  }
  const url = request.nextUrl;
  const requested = url.searchParams.get("site");
  if (requested && UUID.test(requested)) {
    response.cookies.set(SELECTED_SITE_COOKIE, requested, {
      path: "/app",
      sameSite: "lax",
      httpOnly: true,
      secure: url.protocol === "https:",
      maxAge: 60 * 60 * 24 * 365,
    });
    return response;
  }
  if (requested || !isAssistantPage(url.pathname)) return response;
  const saved = request.cookies.get(SELECTED_SITE_COOKIE)?.value;
  if (!saved || !UUID.test(saved)) return response;
  const target = url.clone();
  target.searchParams.set("site", saved);
  return copyAuthState(response, NextResponse.redirect(target));
}
