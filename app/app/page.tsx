import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { PageContainer } from "@/components/layout/PageContainer";
import { Panel } from "@/components/ui/Panel";
import { logout } from "@/lib/auth/actions";
import {
  AuthorizationError,
  requireAuthorization,
  type AuthorizedContext,
} from "@/lib/auth/guard";
import { readSupabasePublicConfig } from "@/lib/env";

export const metadata: Metadata = {
  title: "Workspace",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

async function loadContext(): Promise<AuthorizedContext | null> {
  if (!readSupabasePublicConfig(process.env)) redirect("/login");
  try {
    return await requireAuthorization();
  } catch (error) {
    if (!(error instanceof AuthorizationError)) throw error;
    if (error.status === 401) redirect("/login?next=/app");
    return null;
  }
}

/** Landing point after sign-in. The product interface is a separate task. */
export default async function WorkspacePage() {
  const context = await loadContext();
  const membership = context?.activeMembership;

  return (
    <PageContainer width="text" className="pt-8 pb-16 sm:pt-12">
      <Panel>
        <div className="rounded-card border-line bg-paper border p-7 sm:p-12">
          <h1 className="display-md font-normal">
            {membership ? membership.organization_name : "No workspace yet"}
          </h1>
          <p className="text-body mt-3 text-[1.0625rem]">
            {membership
              ? `You are signed in as ${membership.role}. The workspace interface is in development.`
              : "Your account is not a member of a workspace. Ask an owner or admin for an invitation."}
          </p>
          {membership ? (
            <div className="mt-6 flex flex-wrap gap-5">
              <Link
                className="focus-ring text-link inline-flex min-h-11 items-center"
                href="/app/onboarding"
              >
                Open launch checklist
              </Link>
              <Link
                className="focus-ring text-link inline-flex min-h-11 items-center"
                href="/app/inbox"
              >
                Open conversation inbox
              </Link>
              <Link
                className="focus-ring text-link inline-flex min-h-11 items-center"
                href="/app/portfolio"
              >
                Open agency portfolio
              </Link>
              <Link
                className="focus-ring text-link inline-flex min-h-11 items-center"
                href="/app/analytics"
              >
                Open conversion analytics
              </Link>
              <Link
                className="focus-ring text-link inline-flex min-h-11 items-center"
                href="/app/revenue"
              >
                Open CRM revenue
              </Link>
              <Link
                className="focus-ring text-link inline-flex min-h-11 items-center"
                href="/app/experiments"
              >
                Open question experiments
              </Link>
              <Link
                className="focus-ring text-link inline-flex min-h-11 items-center"
                href="/app/improvements"
              >
                Review AI improvement drafts
              </Link>
              <Link
                className="focus-ring text-link inline-flex min-h-11 items-center"
                href="/app/pilot"
              >
                Open pilot program
              </Link>
              <Link
                className="focus-ring text-link inline-flex min-h-11 items-center"
                href="/app/knowledge"
              >
                Manage knowledge sources
              </Link>
              <Link
                className="focus-ring text-link inline-flex min-h-11 items-center"
                href="/app/agent"
              >
                Configure agent
              </Link>
              <Link
                className="focus-ring text-link inline-flex min-h-11 items-center"
                href="/app/conversions"
              >
                Build conversion forms
              </Link>
              <Link
                className="focus-ring text-link inline-flex min-h-11 items-center"
                href="/app/flows"
              >
                Design flows and templates
              </Link>
              <Link
                className="focus-ring text-link inline-flex min-h-11 items-center"
                href="/app/billing"
              >
                Review plan and usage
              </Link>
              {membership.role === "owner" || membership.role === "admin" ? (
                <Link
                  className="focus-ring text-link inline-flex min-h-11 items-center"
                  href="/app/privacy"
                >
                  Manage privacy and data rights
                </Link>
              ) : null}
            </div>
          ) : null}
          <form action={logout} className="mt-8">
            <SubmitButton label="Sign Out" pendingLabel="Signing out…" />
          </form>
        </div>
      </Panel>
    </PageContainer>
  );
}
