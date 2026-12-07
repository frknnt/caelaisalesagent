import type { ReactNode } from "react";

import { getAuthorizationContext } from "@/lib/auth/guard";
import { readSupabasePublicConfig } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

import { AppShell, type ShellUser } from "./_components/AppShell";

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
  return (
    <AppShell
      user={shell?.user ?? null}
      active={shell?.activeMembership ?? null}
      memberships={shell?.memberships ?? []}
      isAgency={shell?.isAgency ?? false}
    >
      {children}
    </AppShell>
  );
}
