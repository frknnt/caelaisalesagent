"use server";

import { revalidatePath } from "next/cache";

import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

export type ProfileFormState = {
  error: string | null;
  saved: boolean;
};

export type PasswordFormState = {
  error: string | null;
  saved: boolean;
};

export type MfaEnrollResult =
  | { ok: true; factorId: string; qrCode: string; secret: string }
  | { ok: false; error: string };

export type MfaActionResult = {
  ok: boolean;
  error: string | null;
};

async function requireSession() {
  try {
    return { context: await requireAuthorization(), error: null };
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return {
        context: null,
        error: "Bu işlem için oturum açmanız gerekiyor.",
      };
    }
    throw error;
  }
}

export async function updateProfileName(
  _state: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const session = await requireSession();
  if (!session.context) {
    return { error: session.error, saved: false };
  }

  const displayName = String(formData.get("displayName") ?? "").trim();
  if (displayName.length < 2 || displayName.length > 80) {
    return {
      error: "Görünen ad 2 ile 80 karakter arasında olmalıdır.",
      saved: false,
    };
  }

  const client = await createClient();
  const { error } = await client
    .from("profiles")
    .update({ display_name: displayName })
    .eq("id", session.context.user.id);

  if (error) {
    return {
      error: "Profil adı şu an kaydedilemedi. Lütfen tekrar deneyin.",
      saved: false,
    };
  }

  revalidatePath("/app", "layout");
  revalidatePath("/app/account");
  return { error: null, saved: true };
}

export async function updateAccountPassword(
  _state: PasswordFormState,
  formData: FormData,
): Promise<PasswordFormState> {
  const session = await requireSession();
  if (!session.context) {
    return { error: session.error, saved: false };
  }

  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!currentPassword) {
    return { error: "Mevcut şifrenizi girin.", saved: false };
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    return {
      error: "Yeni şifre en az 8, en fazla 128 karakter olmalıdır.",
      saved: false,
    };
  }
  if (newPassword !== confirmPassword) {
    return { error: "Yeni şifreler aynı değil.", saved: false };
  }
  if (newPassword === currentPassword) {
    return {
      error: "Yeni şifre mevcut şifrenizden farklı olmalıdır.",
      saved: false,
    };
  }

  const client = await createClient();
  const email = session.context.user.email;
  if (email) {
    const { error: verifyError } = await client.auth.signInWithPassword({
      email,
      password: currentPassword,
    });
    if (verifyError) {
      return { error: "Mevcut şifreniz doğrulanamadı.", saved: false };
    }
  }

  const { error: updateError } = await client.auth.updateUser({
    password: newPassword,
  });
  if (updateError) {
    return {
      error: "Şifre şu an güncellenemedi. Lütfen tekrar deneyin.",
      saved: false,
    };
  }

  revalidatePath("/app/account");
  return { error: null, saved: true };
}

export async function startMfaEnrollment(): Promise<MfaEnrollResult> {
  const session = await requireSession();
  if (!session.context) {
    return { ok: false, error: session.error };
  }

  const client = await createClient();
  const existing = await client.auth.mfa.listFactors();
  for (const factor of existing.data?.all ?? []) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      await client.auth.mfa.unenroll({ factorId: factor.id });
    }
  }

  const { data, error } = await client.auth.mfa.enroll({
    factorType: "totp",
    issuer: "Cael",
    friendlyName: "Cael Authenticator",
  });
  if (error || !data) {
    if (error?.code === "mfa_totp_enroll_disabled") {
      return {
        ok: false,
        error:
          "Bu ortamda TOTP iki adımlı doğrulama kapalı. Supabase Auth yapılandırmasında TOTP etkinleştirilmelidir.",
      };
    }
    return {
      ok: false,
      error: "İki adımlı doğrulama kurulumu başlatılamadı. Tekrar deneyin.",
    };
  }

  return {
    ok: true,
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
  };
}

export async function verifyMfaEnrollment(
  factorId: string,
  rawCode: string,
): Promise<MfaActionResult> {
  const session = await requireSession();
  if (!session.context) {
    return { ok: false, error: session.error };
  }

  const code = rawCode.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, error: "6 haneli doğrulama kodunu girin." };
  }

  const client = await createClient();
  const { data: challenge, error: challengeError } =
    await client.auth.mfa.challenge({ factorId });
  if (challengeError || !challenge) {
    return {
      ok: false,
      error: "Doğrulama oturumu başlatılamadı. Tekrar deneyin.",
    };
  }

  const { error: verifyError } = await client.auth.mfa.verify({
    factorId,
    challengeId: challenge.id,
    code,
  });
  if (verifyError) {
    return {
      ok: false,
      error: "Kod doğrulanamadı. Uygulamanızdaki güncel 6 haneli kodu girin.",
    };
  }

  revalidatePath("/app/account");
  return { ok: true, error: null };
}

export async function disableMfaFactor(
  factorId: string,
): Promise<MfaActionResult> {
  const session = await requireSession();
  if (!session.context) {
    return { ok: false, error: session.error };
  }

  if (!factorId) {
    return { ok: false, error: "Geçersiz doğrulayıcı kaydı." };
  }

  const client = await createClient();
  const { error } = await client.auth.mfa.unenroll({ factorId });
  if (error) {
    return {
      ok: false,
      error: "İki adımlı doğrulama şu an kaldırılamadı. Tekrar deneyin.",
    };
  }

  revalidatePath("/app/account");
  return { ok: true, error: null };
}
