import "server-only";

import { notFound, redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

import {
  canOpenSection,
  isPlatformRole,
  type PlatformRole,
  type PlatformSection,
} from "./roles";

export type PlatformContext = {
  userId: string;
  /** The staff member's own sign-in address, shown only to them. */
  email: string | null;
  role: PlatformRole;
  mfa: boolean;
};

/**
 * The caller's platform role. `null` for anyone who is not active staff; the
 * panel then answers 404 so it does not reveal that it exists.
 */
export async function getPlatformContext(): Promise<
  { signedIn: false } | { signedIn: true; context: PlatformContext | null }
> {
  const client = await createClient();
  const { data: userData } = await client.auth.getUser();
  if (!userData.user) return { signedIn: false };
  const { data, error } = await client.rpc("platform_context");
  if (error || !data || typeof data !== "object" || Array.isArray(data))
    return { signedIn: true, context: null };
  const value = data as Record<string, unknown>;
  if (!isPlatformRole(value.role)) return { signedIn: true, context: null };
  return {
    signedIn: true,
    context: {
      userId: userData.user.id,
      email: userData.user.email ?? null,
      role: value.role,
      mfa: value.mfa === true,
    },
  };
}

/** Staff signed in, with or without MFA (the MFA page itself). */
export async function requirePlatformStaff(next = "/admin") {
  const result = await getPlatformContext();
  if (!result.signedIn) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!result.context) notFound();
  return result.context;
}

/** Staff with MFA whose role opens the section. */
export async function requirePlatformSection(
  section: PlatformSection,
  next = "/admin",
) {
  const context = await requirePlatformStaff(next);
  if (!context.mfa) redirect(`/admin/mfa?next=${encodeURIComponent(next)}`);
  if (!canOpenSection(context.role, section)) redirect("/admin?denied=1");
  return context;
}
