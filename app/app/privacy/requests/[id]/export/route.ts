import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// POST so a link preview or prefetch cannot complete an access request.
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAuthorization("privacy:manage");
  } catch (error) {
    if (error instanceof AuthorizationError)
      return Response.json({ error: error.code }, { status: error.status });
    throw error;
  }
  const { id } = await params;
  if (!UUID.test(id))
    return Response.json({ error: "NOT_FOUND" }, { status: 404 });
  const client = await createClient();
  const { data, error } = await client.rpc("export_data_subject_request", {
    p_request_id: id,
  });
  if (error || !data)
    return Response.json(
      { error: "EXPORT_UNAVAILABLE" },
      { status: 409, headers: { "cache-control": "no-store" } },
    );
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="cael-subject-export-${id.slice(0, 8)}.json"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
