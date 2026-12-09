import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import type { OrganizationRole } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import {
  assignableRoles,
  canManageMember,
  invitableRoles,
  roleLabels,
} from "@/lib/workspace/team";

import { AssistantPage, card } from "../_components/AssistantPage";
import {
  InviteForm,
  MemberControls,
  RevokeInvitation,
} from "./_components/TeamForms";

export const metadata: Metadata = {
  title: "Ekip",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const date = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium" });

export default async function TeamPage() {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/team");
    throw error;
  }
  const membership = context.activeMembership;
  const actor = membership.role;
  const manages = actor === "owner" || actor === "admin";
  const supabase = await createClient();
  const [{ data: members, error }, { data: invitations, error: inviteError }] =
    await Promise.all([
      supabase
        .from("memberships")
        .select("user_id, role, created_at, profiles(display_name)")
        .eq("organization_id", membership.organization_id)
        .order("created_at", { ascending: true }),
      manages
        ? supabase
            .from("organization_invitations")
            .select("id, email, role, expires_at, created_at")
            .eq("organization_id", membership.organization_id)
            .is("accepted_at", null)
            .is("revoked_at", null)
            .gt("expires_at", new Date().toISOString())
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [], error: null }),
    ]);
  if (error || inviteError) throw new Error("team_unavailable");
  const self = context.user.id;

  return (
    <AssistantPage
      title="Ekip"
      intro="Her ekip arkadaşının kendi girişi olur; kimse parola paylaşmaz. Rolü istediğiniz an değiştirebilir veya erişimi kaldırabilirsiniz."
    >
      {manages ? (
        <section className={card} aria-labelledby="invite-title">
          <h2 id="invite-title" className="text-xl font-medium">
            Ekip arkadaşı davet et
          </h2>
          <p className="text-body mt-2 text-sm">
            Davet 7 gün geçerlidir ve yalnız davet edilen e-postayla kabul
            edilir.
          </p>
          <InviteForm roles={invitableRoles(actor)} />
        </section>
      ) : (
        <p className="text-body">
          Ekibi yalnız sahip ve yöneticiler yönetir. Sizin rolünüz:{" "}
          {roleLabels[actor]}.
        </p>
      )}

      <section className={card} aria-labelledby="members-title">
        <h2 id="members-title" className="text-xl font-medium">
          Üyeler ({members.length})
        </h2>
        <ul className="divide-line mt-4 divide-y">
          {members.map((member) => {
            const role = member.role as OrganizationRole;
            const name = member.profiles?.display_name ?? "Adsız üye";
            const isSelf = member.user_id === self;
            return (
              <li
                key={member.user_id}
                className="flex flex-wrap items-start justify-between gap-3 py-4"
              >
                <div className="min-w-0">
                  <p className="font-medium">
                    {name}
                    {isSelf ? (
                      <span className="text-body font-normal"> (siz)</span>
                    ) : null}
                  </p>
                  <p className="text-body text-sm">
                    {roleLabels[role] ?? role} · Katıldı{" "}
                    {date.format(new Date(member.created_at))}
                  </p>
                </div>
                {!isSelf && canManageMember(actor, role) ? (
                  <MemberControls
                    userId={member.user_id}
                    name={name}
                    role={role}
                    roles={assignableRoles(actor)}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      {manages ? (
        <section className={card} aria-labelledby="pending-title">
          <h2 id="pending-title" className="text-xl font-medium">
            Bekleyen davetler
          </h2>
          {invitations.length === 0 ? (
            <p className="text-body mt-3">Bekleyen davet yok.</p>
          ) : (
            <ul className="divide-line mt-4 divide-y">
              {invitations.map((invite) => (
                <li
                  key={invite.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{invite.email}</p>
                    <p className="text-body text-sm">
                      {roleLabels[invite.role as OrganizationRole]} · Son gün{" "}
                      {date.format(new Date(invite.expires_at))}
                    </p>
                  </div>
                  <RevokeInvitation id={invite.id} email={invite.email} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </AssistantPage>
  );
}
