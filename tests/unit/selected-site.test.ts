import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it } from "vitest";

import {
  keepSelectedSite,
  SELECTED_SITE_COOKIE,
} from "@/lib/site/selected-site";

const SITE = "11111111-2222-4333-8444-555555555555";

function run(path: string, cookie?: string, method = "GET") {
  const request = new NextRequest(`http://localhost:3000${path}`, {
    method,
    headers: cookie ? { cookie: `${SELECTED_SITE_COOKIE}=${cookie}` } : {},
  });
  return keepSelectedSite(request, NextResponse.next());
}

describe("selected assistant", () => {
  it("remembers the assistant opened with ?site=", () => {
    const response = run(`/app/overview?site=${SITE}`);
    expect(response.cookies.get(SELECTED_SITE_COOKIE)?.value).toBe(SITE);
  });

  it("adds the remembered assistant to assistant pages", () => {
    const response = run("/app/knowledge", SITE);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      `http://localhost:3000/app/knowledge?site=${SITE}`,
    );
  });

  it("leaves other pages, other sites, bad ids and writes alone", () => {
    expect(run("/app/leads", SITE).status).toBe(200);
    expect(run("/app/leads?x=1", SITE).headers.get("location")).toBeNull();
    expect(run("/app/knowledge", "nope").status).toBe(200);
    expect(run("/app/knowledge", SITE, "POST").status).toBe(200);
    const other = "99999999-2222-4333-8444-555555555555";
    expect(run(`/app/knowledge?site=${other}`, SITE).status).toBe(200);
  });
});
