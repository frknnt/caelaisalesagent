import { CircleCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";

import { TextField } from "@/components/forms/Field";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { PageContainer } from "@/components/layout/PageContainer";
import { requestPasswordReset } from "@/lib/auth/actions";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "Şifremi unuttum",
  description: "Cael hesabınız için şifre yenileme bağlantısı isteyin.",
  path: "/forgot-password",
  noIndex: true,
});

const errorMessages: Record<string, string> = {
  email: "Geçerli bir e-posta adresi girin.",
  rate_limited:
    "Kısa sürede çok fazla istek geldi. Birkaç dakika sonra tekrar deneyin.",
  configuration: "Bu ortamda şifre yenileme henüz bağlı değil.",
};

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; sent?: string }>;
}) {
  const { error, sent } = await searchParams;
  const message = typeof error === "string" ? errorMessages[error] : undefined;

  return (
    <PageContainer width="text" className="pt-16 pb-24">
      <section
        aria-labelledby="forgot-title"
        className="border-line bg-paper rounded-[1.5rem] border p-7"
      >
        <h1 id="forgot-title" className="display-sm">
          Şifremi unuttum
        </h1>
        {sent ? (
          <p
            role="status"
            className="bg-mint-soft mt-5 flex gap-3 rounded-2xl p-4 leading-snug"
          >
            <CircleCheck
              aria-hidden="true"
              className="text-mint-ink mt-0.5 size-5 shrink-0"
            />
            Bu adresle bir Cael hesabı varsa birkaç dakika içinde şifre yenileme
            bağlantısı gelir. Gelen kutunuzu ve istenmeyen klasörünü kontrol
            edin.
          </p>
        ) : (
          <>
            <p className="text-body mt-3">
              Hesabınızın e-posta adresini yazın; şifrenizi yenilemeniz için bir
              bağlantı gönderelim.
            </p>
            <form action={requestPasswordReset} className="mt-6 space-y-5">
              {message ? (
                <p
                  role="alert"
                  className="bg-rose-soft flex gap-3 rounded-2xl p-4 leading-snug"
                >
                  <TriangleAlert
                    aria-hidden="true"
                    className="text-rose-ink mt-0.5 size-5 shrink-0"
                  />
                  {message}
                </p>
              ) : null}
              <TextField
                id="email"
                name="email"
                type="email"
                label="İş e-postası"
                autoComplete="username"
                required
              />
              <SubmitButton
                label="Yenileme bağlantısı gönder"
                pendingLabel="Gönderiliyor…"
                className="w-full"
              />
            </form>
          </>
        )}
        <p className="text-body mt-6">
          <Link
            href="/login"
            className="text-ink inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
          >
            Girişe dön
          </Link>
        </p>
      </section>
    </PageContainer>
  );
}
