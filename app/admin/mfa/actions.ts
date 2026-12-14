"use server";

import { redirect } from "next/navigation";

import { requirePlatformStaff } from "@/lib/platform/guard";
import { safeAdminNext } from "@/lib/platform/validation";
import { createClient } from "@/lib/supabase/server";

export type MfaState = { error: string | null };
export type EnrollState =
  | { status: "idle"; error: string | null }
  | { status: "enrolled"; factorId: string; qrCode: string; secret: string };

export async function startAdminMfaEnrollment(): Promise<EnrollState> {
  await requirePlatformStaff("/admin/mfa");
  const client = await createClient();
  const existing = await client.auth.mfa.listFactors();
  for (const factor of existing.data?.all ?? []) {
    if (factor.factor_type === "totp" && factor.status === "unverified")
      await client.auth.mfa.unenroll({ factorId: factor.id });
  }
  const { data, error } = await client.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: `Cael Yönetim ${new Date().toISOString().slice(0, 10)}`,
  });
  if (error || !data)
    return {
      status: "idle",
      error: "Doğrulayıcı kurulumu başlatılamadı. Tekrar deneyin.",
    };
  return {
    status: "enrolled",
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
  };
}

export async function verifyAdminMfa(
  _state: MfaState,
  formData: FormData,
): Promise<MfaState> {
  await requirePlatformStaff("/admin/mfa");
  const factorId = String(formData.get("factorId") ?? "");
  const code = String(formData.get("code") ?? "").replace(/\s+/g, "");
  if (!/^[0-9a-f-]{36}$/.test(factorId))
    return { error: "Doğrulayıcı bulunamadı. Sayfayı yenileyin." };
  if (!/^\d{6}$/.test(code)) return { error: "6 haneli kodu girin." };
  const client = await createClient();
  const { error } = await client.auth.mfa.challengeAndVerify({
    factorId,
    code,
  });
  if (error)
    return { error: "Kod doğrulanamadı. Uygulamadaki güncel kodu girin." };
  redirect(safeAdminNext(formData.get("next")));
}
