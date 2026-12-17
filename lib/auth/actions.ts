"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { readRuntimeConfig } from "@/lib/env";
import { createLogger } from "@/lib/observability/logger";
import { readRequestContext } from "@/lib/observability/request-context";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  assertRequestedOrganization,
  requireAuthorization,
} from "./guard";
import { safeNextPath, validateNewPassword } from "./password";
import { roles, type OrganizationRole } from "./permissions";

const safeNext = (value: FormDataEntryValue | null) => safeNextPath(value);

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(formData.get("next"));
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  const logger = createLogger({
    context: readRequestContext(await headers()),
  });
  if (error) {
    logger.warn("auth.login_failed", {
      code: error.code ?? "unknown",
      status: error.status ?? null,
    });
    redirect(
      `/login?error=invalid_credentials&next=${encodeURIComponent(next)}`,
    );
  }
  logger.info("auth.login_succeeded");
  redirect(next);
}

/**
 * Sets the password of the user an e-mail link just signed in (invite or
 * reset). The link's session is the proof; the old password is not asked.
 */
export async function setPassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const repeat = String(formData.get("password_confirm") ?? "");
  const next = safeNextPath(formData.get("next"));
  const back = (error: string) =>
    redirect(
      `/auth/set-password?error=${error}&next=${encodeURIComponent(next)}`,
    );
  const invalid = validateNewPassword(password, repeat);
  if (invalid) back(invalid);

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect(`/login?next=${encodeURIComponent(next)}`);
  const { error } = await supabase.auth.updateUser({ password });
  const logger = createLogger({
    context: readRequestContext(await headers()),
  });
  // Re-entering the password the account already has is not a failure.
  if (error && error.code !== "same_password") {
    logger.warn("auth.password_set_failed", {
      code: error.code ?? "unknown",
      status: error.status ?? null,
    });
    back(error.code === "weak_password" ? "weak" : "failed");
  }
  logger.info("auth.password_set");
  redirect(next);
}

const emailShape = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

/**
 * Sends a password reset link. The answer is the same whether or not the
 * address has an account, so the form does not reveal who is a customer.
 * The link lands on /auth/confirm, which signs the user in and asks for a
 * new password on /auth/set-password.
 */
export async function requestPasswordReset(formData: FormData) {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  if (!emailShape.test(email) || email.length > 254)
    redirect("/forgot-password?error=email");
  const runtime = readRuntimeConfig(
    process.env,
    process.env.NODE_ENV === "production" ? "production" : "development",
  );
  if (!runtime.ok) redirect("/forgot-password?error=configuration");
  const logger = createLogger({
    context: readRequestContext(await headers()),
  });
  // The service client sends an implicit-flow link (tokens in the URL
  // fragment), which /auth/confirm turns into the cookie session.
  const { error } = await createAdminClient().auth.resetPasswordForEmail(
    email,
    { redirectTo: `${runtime.value.appBaseUrl}/auth/confirm?next=/app` },
  );
  if (error && error.status === 429)
    redirect("/forgot-password?error=rate_limited");
  if (error)
    logger.warn("auth.password_reset_failed", {
      code: error.code ?? "unknown",
      status: error.status ?? null,
    });
  else logger.info("auth.password_reset_requested");
  redirect("/forgot-password?sent=1");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  (await cookies()).delete(ACTIVE_ORGANIZATION_COOKIE);
  redirect("/login");
}

export async function switchOrganization(formData: FormData) {
  const requestedId = String(formData.get("organizationId") ?? "");
  const context = await requireAuthorization();
  if (
    !context.memberships.some((item) => item.organization_id === requestedId)
  ) {
    assertRequestedOrganization(
      requestedId,
      context.activeMembership.organization_id,
    );
  }
  (await cookies()).set(ACTIVE_ORGANIZATION_COOKIE, requestedId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect("/app");
}

export async function inviteMember(formData: FormData) {
  const context = await requireAuthorization("invitations:manage");
  const organizationId = String(formData.get("organizationId") ?? "");
  assertRequestedOrganization(
    organizationId,
    context.activeMembership.organization_id,
  );
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const role = String(formData.get("role") ?? "viewer") as OrganizationRole;
  if (!roles.includes(role) || role === "owner")
    redirect("/app/team?error=invalid_role");

  const supabase = await createClient();
  const expiresAt = new Date(
    Date.now() + 7 * 24 * 60 * 60 * 1000,
  ).toISOString();
  const { data, error } = await supabase.rpc("create_organization_invitation", {
    p_organization_id: organizationId,
    p_email: email,
    p_role: role,
    p_expires_at: expiresAt,
  });
  if (error || !data) redirect("/app/team?error=invitation_failed");

  const invitation = data as { id: string };
  const runtime = readRuntimeConfig(
    process.env,
    process.env.NODE_ENV === "production" ? "production" : "development",
  );
  if (!runtime.ok) redirect("/app/team?error=configuration");
  const admin = createAdminClient();
  const { error: inviteError } = await admin.auth.admin.inviteUserByEmail(
    email,
    {
      redirectTo: `${runtime.value.appBaseUrl}/invite/${invitation.id}`,
    },
  );
  if (inviteError) {
    await supabase.rpc("revoke_organization_invitation", {
      p_invitation_id: invitation.id,
    });
    redirect("/app/team?error=email_failed");
  }
  redirect("/app/team?sent=1");
}

export async function acceptInvitation(invitationId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_organization_invitation", {
    p_invitation_id: invitationId,
  });
  if (error) redirect(`/invite/${invitationId}?error=invalid_invitation`);
  redirect("/app");
}
