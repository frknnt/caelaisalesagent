import { TriangleAlert } from "lucide-react";
import { redirect } from "next/navigation";

import { PasswordFields } from "@/components/forms/PasswordFields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { PageContainer } from "@/components/layout/PageContainer";
import { setPassword } from "@/lib/auth/actions";
import { PASSWORD_MIN_LENGTH, safeNextPath } from "@/lib/auth/password";
import { pageMetadata } from "@/lib/site/metadata";
import { createClient } from "@/lib/supabase/server";

export const metadata = pageMetadata({
  title: "Şifrenizi belirleyin",
  description: "Cael hesabınız için şifre belirleyin.",
  path: "/auth/set-password",
  noIndex: true,
});
export const dynamic = "force-dynamic";

const errorMessages: Record<string, string> = {
  too_short: `Şifre en az ${PASSWORD_MIN_LENGTH} karakter olmalı.`,
  too_long: "Şifre çok uzun. Daha kısa bir şifre seçin.",
  mismatch: "Girdiğiniz iki şifre aynı değil. İki alana da aynısını yazın.",
  weak: "Bu şifre çok zayıf. Daha uzun veya tahmini zor bir şifre seçin.",
  failed: "Şifre kaydedilemedi. Biraz sonra tekrar deneyin.",
};

export default async function SetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string | string[];
    next?: string | string[];
  }>;
}) {
  const { error, next: rawNext } = await searchParams;
  const next = safeNextPath(rawNext);
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect(`/login?next=${encodeURIComponent(next)}`);
  const message = typeof error === "string" ? errorMessages[error] : undefined;

  return (
    <PageContainer width="text" className="pt-16 pb-24">
      <section className="border-line bg-paper rounded-[1.5rem] border p-7">
        <h1 className="display-sm">Şifrenizi belirleyin</h1>
        <p className="text-body mt-3">
          {data.user.email} hesabı için bir şifre seçin. Sonraki girişlerinizde
          bu e-posta ve şifreyi kullanacaksınız.
        </p>
        <form action={setPassword} className="mt-6 space-y-5">
          <input type="hidden" name="next" value={next} />
          {message ? (
            <p
              role="alert"
              className="bg-rose-soft flex gap-3 rounded-2xl p-4 leading-snug"
            >
              <TriangleAlert
                className="text-rose-ink mt-0.5 size-5 shrink-0"
                aria-hidden="true"
              />
              {message}
            </p>
          ) : null}
          <PasswordFields minLength={PASSWORD_MIN_LENGTH} />
          <p className="text-body text-sm">
            En az {PASSWORD_MIN_LENGTH} karakter.
          </p>
          <SubmitButton
            label="Şifreyi kaydet ve devam et"
            pendingLabel="Kaydediliyor…"
          />
        </form>
      </section>
    </PageContainer>
  );
}
