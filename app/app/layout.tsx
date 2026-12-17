import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { getAuthorizationContext } from "@/lib/auth/guard";
import { readSupabasePublicConfig } from "@/lib/env";
import { PATHNAME_HEADER } from "@/lib/site/pathname-header";
import { createClient } from "@/lib/supabase/server";

import { AppShell, type ShellUser } from "./_components/AppShell";
import { NoWorkspace } from "./_components/NoWorkspace";
import { isPanelPage } from "./_components/nav-items";

async function loadShell() {
  if (!readSupabasePublicConfig(process.env)) return null;
  try {
    const context = await getAuthorizationContext();
    const client = await createClient();
    const { data: profile } = await client
      .from("profiles")
      .select("display_name")
      .eq("id", context.user.id)
      .maybeSingle();
    const { count: agencyCount } = await client
      .from("agency_memberships")
      .select("agency_id", { count: "exact", head: true })
      .eq("user_id", context.user.id);
    const email = context.user.email ?? null;
    const user: ShellUser = {
      name: profile?.display_name?.trim() || email?.split("@")[0] || "Hesabım",
      email,
    };
    return { ...context, user, isAgency: (agencyCount ?? 0) > 0 };
  } catch {
    // Pages own the auth redirects; the shell just renders without a user.
    return null;
  }
}

export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  const shell = await loadShell();
  // Every panel page needs a workspace. A signed-in user without one (and
  // without an agency) gets the same plain screen on every page instead of
  // each page failing on its own.
  const noWorkspace =
    shell !== null && shell.memberships.length === 0 && !shell.isAgency;
  // Only real panel pages get that screen; any other path (an unknown or
  // test-only route) keeps its 404 rather than answering 200.
  if (
    noWorkspace &&
    !isPanelPage((await headers()).get(PATHNAME_HEADER) ?? "/app")
  )
    notFound();
  return (
    <AppShell
      user={shell?.user ?? null}
      active={shell?.activeMembership ?? null}
      memberships={shell?.memberships ?? []}
      isAgency={shell?.isAgency ?? false}
    >
      {noWorkspace ? <NoWorkspace /> : children}
    </AppShell>
  );
}
