import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import { cn } from "@/lib/cn";
import { loadAppearance } from "@/lib/workspace/widget-appearance-repository";

import { AppearanceForm } from "./_components/AppearanceForm";

export const metadata: Metadata = {
  title: "Widget görünümü",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function AppearancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/appearance");
    throw error;
  }
  const params = await searchParams;
  const requested = typeof params.site === "string" ? params.site : "";
  const page = await loadAppearance(
    context.activeMembership.organization_id,
    requested,
  );
  if (!page) redirect("/app");

  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-body text-sm">{page.site.name}</p>
          <h1 className="font-display mt-1 text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
            Widget görünümü
          </h1>
          <p className="text-body mt-2 max-w-2xl">
            Ziyaretçilerin sitenizde gördüğü sohbet düğmesi ve penceresi.
            Kaydettiğinizde canlı widget&apos;a da uygulanır.
          </p>
        </div>
        {page.sites.length > 1 ? (
          <nav aria-label="Site seç" className="flex flex-wrap gap-2">
            {page.sites.map((site) => (
              <Link
                key={site.id}
                href={`/app/appearance?site=${site.id}`}
                aria-current={site.id === page.site.id ? "page" : undefined}
                className={cn(
                  "focus-ring inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold",
                  site.id === page.site.id
                    ? "border-ink"
                    : "border-line hover:border-edge",
                )}
              >
                {site.name}
              </Link>
            ))}
          </nav>
        ) : null}
      </header>

      <AppearanceForm
        // A new site starts from its own saved values.
        key={page.site.id}
        siteId={page.site.id}
        agentName={page.agentName ?? page.site.name}
        welcome={page.welcome ?? ""}
        initial={page.look}
        canEdit={hasPermission(context.activeMembership.role, "agent:manage")}
      />
    </PageContainer>
  );
}
