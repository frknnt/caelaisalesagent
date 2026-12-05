import { withApiObservability } from "@/lib/observability/api-route";
import { hashExportToken, isExportToken } from "@/lib/privacy/export-token";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const notFound = () =>
  Response.json(
    { error: "NOT_FOUND" },
    { status: 404, headers: { "cache-control": "no-store" } },
  );

/**
 * The token travels in the request body, never in a URL, so it does not reach
 * access logs, browser history or referrer headers. Only its hash is looked up.
 */
export const POST = withApiObservability(
  "/api/privacy/v1/export",
  async ({ request }) => {
    const body = (await request.json().catch(() => null)) as {
      token?: unknown;
    } | null;
    const token = typeof body?.token === "string" ? body.token : "";
    if (!isExportToken(token)) return notFound();
    const { data, error } = await createAdminClient().rpc(
      "consume_data_subject_export_link",
      { p_token_hash: hashExportToken(token) },
    );
    if (error) throw new Error("PRIVACY_EXPORT_UNAVAILABLE");
    if (!data) return notFound();
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition":
          'attachment; filename="cael-kisisel-veriler.json"',
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  },
);
