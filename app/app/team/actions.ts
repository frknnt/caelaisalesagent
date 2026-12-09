"use server";

import { revalidatePath } from "next/cache";

import { requireAuthorization } from "@/lib/auth/guard";
import { roles, type OrganizationRole } from "@/lib/auth/permissions";
import { readRuntimeConfig } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { parseInvite, teamErrorMessage } from "@/lib/workspace/team";

export type TeamState = {
  status: "idle" | "success" | "error";
  message: string;
  link?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (message: string): TeamState => ({ status: "error", message });

async function manager() {
  const context = await requireAuthorization("members:manage");
  return context.activeMembership;
}

export async function inviteAction(
  _state: TeamState,
  form: FormData,
): Promise<TeamState> {
  const membership = await manager();
  const input = parseInvite(form, membership.role);
  if ("error" in input) return fail(input.error);
  const runtime = readRuntimeConfig(
    process.env,
    process.env.NODE_ENV === "production" ? "production" : "development",
  );
  if (!runtime.ok) return fail("Davet bağlantısı oluşturulamadı.");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_organization_invitation", {
    p_organization_id: membership.organization_id,
    p_email: input.email,
    p_role: input.role,
    p_expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  });
  if (error || !data) return fail(teamErrorMessage(error ?? {}));
  const link = `${runtime.value.appBaseUrl}/invite/${(data as { id: string }).id}`;

  // New addresses get a sign-up e-mail. An existing account gets no mail from
  // Supabase, so the link is shown to share by hand either way.
  const { error: mailError } =
    await createAdminClient().auth.admin.inviteUserByEmail(input.email, {
      redirectTo: link,
    });
  revalidatePath("/app/team");
  return {
    status: "success",
    message: mailError
      ? "Davet oluşturuldu. Bu adres zaten kayıtlı olduğu için e-posta gönderilmedi; bağlantıyı kendiniz iletin."
      : "Davet e-postası gönderildi. Bağlantıyı ayrıca da iletebilirsiniz.",
    link,
  };
}

export async function revokeInvitationAction(
  _state: TeamState,
  form: FormData,
): Promise<TeamState> {
  await manager();
  const id = String(form.get("invitationId") ?? "");
  if (!UUID.test(id)) return fail("Davet bulunamadı.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_organization_invitation", {
    p_invitation_id: id,
  });
  if (error) return fail(teamErrorMessage(error));
  revalidatePath("/app/team");
  return { status: "success", message: "Davet geri alındı." };
}

export async function changeRoleAction(
  _state: TeamState,
  form: FormData,
): Promise<TeamState> {
  const membership = await manager();
  const userId = String(form.get("userId") ?? "");
  const role = String(form.get("role") ?? "") as OrganizationRole;
  if (!UUID.test(userId) || !roles.includes(role)) return fail("Geçersiz rol.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("change_organization_member_role", {
    p_organization_id: membership.organization_id,
    p_user_id: userId,
    p_role: role,
  });
  if (error) return fail(teamErrorMessage(error));
  revalidatePath("/app/team");
  return { status: "success", message: "Rol güncellendi." };
}

export async function removeMemberAction(
  _state: TeamState,
  form: FormData,
): Promise<TeamState> {
  const membership = await manager();
  const userId = String(form.get("userId") ?? "");
  if (!UUID.test(userId)) return fail("Üye bulunamadı.");
  if (form.get("confirm") !== "on")
    return fail("Çıkarmak için onay kutusunu işaretleyin.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_organization_member", {
    p_organization_id: membership.organization_id,
    p_user_id: userId,
  });
  if (error) return fail(teamErrorMessage(error));
  revalidatePath("/app/team");
  return { status: "success", message: "Üye ekipten çıkarıldı." };
}
