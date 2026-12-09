import type { OrganizationRole } from "@/lib/auth/permissions";

export const roleLabels: Record<OrganizationRole, string> = {
  owner: "Sahip",
  admin: "Yönetici",
  editor: "Düzenleyici",
  sales: "Satış",
  viewer: "İzleyici",
};

export const roleHints: Record<OrganizationRole, string> = {
  owner: "Her şey, faturalama ve silme dahil.",
  admin: "Ekip, ayarlar ve gizlilik; sahipleri yönetemez.",
  editor: "Bilgi, temsilci ayarları ve formlar.",
  sales: "Gelen kutusu ve potansiyel müşteriler.",
  viewer: "Yalnız görüntüleme ve önizleme.",
};

/** Roles an actor may hand out; an admin cannot create another admin. */
export function invitableRoles(actor: OrganizationRole): OrganizationRole[] {
  if (actor === "owner") return ["admin", "editor", "sales", "viewer"];
  if (actor === "admin") return ["editor", "sales", "viewer"];
  return [];
}

/** Whether an actor may change or remove a member with the target role. */
export function canManageMember(
  actor: OrganizationRole,
  target: OrganizationRole,
) {
  if (actor === "owner") return true;
  if (actor === "admin") return target !== "owner" && target !== "admin";
  return false;
}

/** Roles an actor may move a member to. */
export function assignableRoles(actor: OrganizationRole): OrganizationRole[] {
  if (actor === "owner") return ["owner", "admin", "editor", "sales", "viewer"];
  if (actor === "admin") return ["editor", "sales", "viewer"];
  return [];
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function parseInvite(
  form: FormData,
  actor: OrganizationRole,
): { email: string; role: OrganizationRole } | { error: string } {
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase();
  const role = String(form.get("role") ?? "") as OrganizationRole;
  if (!EMAIL.test(email) || email.length > 254)
    return { error: "Geçerli bir e-posta adresi girin." };
  if (!invitableRoles(actor).includes(role))
    return { error: "Bu rolü davet edemezsiniz." };
  return { email, role };
}

const messages: Record<string, string> = {
  permission_denied: "Bu işlem için yetkiniz yok.",
  last_owner_required: "Çalışma alanında en az bir sahip kalmalı.",
  self_role_change_forbidden: "Kendi rolünüzü değiştiremezsiniz.",
  self_removal_forbidden: "Kendinizi ekipten çıkaramazsınız.",
  "23505": "Bu e-posta için bekleyen bir davet zaten var.",
};

export function teamErrorMessage(error: { message?: string; code?: string }) {
  return (
    messages[error.message ?? ""] ??
    messages[error.code ?? ""] ??
    "İşlem tamamlanamadı. Biraz sonra tekrar deneyin."
  );
}
