import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AssistantRedirectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const site = typeof params.site === "string" ? params.site.trim() : "";
  redirect(
    site ? `/app/overview?site=${encodeURIComponent(site)}` : "/app/overview",
  );
}
