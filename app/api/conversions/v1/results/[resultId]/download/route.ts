import { getResult, recordDelivery } from "@/lib/instant-results/repository";

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character] ?? "",
  );

export async function GET(
  request: Request,
  { params }: { params: Promise<{ resultId: string }> },
) {
  const { resultId } = await params;
  const sessionId = new URL(request.url).searchParams.get("session");
  const result = await getResult(resultId);
  if (!result || result.sessionId !== sessionId)
    return new Response("Not found", { status: 404 });
  await recordDelivery(resultId, "download");
  const sections = result.sections
    .map(
      (section) =>
        `<section><h2>${escape(section.title)}</h2><p>${escape(section.body)}</p><ul>${section.items.map((item) => `<li>${escape(item)}</li>`).join("")}</ul></section>`,
    )
    .join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>${escape(result.title)}</title><style>body{font:16px/1.55 system-ui;max-width:48rem;margin:3rem auto;padding:0 1.25rem;color:#17232b}h1,h2{line-height:1.15}section{margin:2rem 0}.note{border-left:4px solid #0b7188;padding:.75rem 1rem;background:#eef8fa}</style></head><body><main><h1>${escape(result.title)}</h1><p>${escape(result.narrative)}</p>${sections}<section><h2>Assumptions</h2><ul>${result.assumptions.map((item) => `<li>${escape(item)}</li>`).join("")}</ul></section><p class="note">${escape(result.disclaimer)}</p></main></body></html>`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `attachment; filename="cael-result-${result.id}.html"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
    },
  });
}
