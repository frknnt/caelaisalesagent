import { TriangleAlert } from "lucide-react";
import Link from "next/link";

import { LogoMark } from "@/components/brand/Logo";
import { TextField } from "@/components/forms/Field";
import { PasswordInput } from "@/components/forms/PasswordFields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { PageContainer } from "@/components/layout/PageContainer";
import { Panel } from "@/components/ui/Panel";
import { routes } from "@/data/navigation";
import { login } from "@/lib/auth/actions";
import { readSupabasePublicConfig } from "@/lib/env";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "Giriş yap",
  description: "Cael AI Sales Agent çalışma alanınıza giriş yapın.",
  path: "/login",
  noIndex: true,
});

interface LoginPageProps {
  searchParams: Promise<{
    error?: string | string[];
    next?: string | string[];
  }>;
}

const errorMessages: Record<string, string> = {
  invalid_credentials:
    "E-posta ve şifre eşleşmiyor. İkisini de kontrol edip tekrar deneyin.",
  callback:
    "Bu giriş bağlantısı artık geçerli değil. Yenisini isteyin ya da aşağıdan giriş yapın.",
  link_expired:
    "Bu bağlantının süresi dolmuş veya daha önce kullanılmış. Şifre yenileme bağlantısıysa yenisini isteyin; davet bağlantısıysa Cael ekibinden yeni davet isteyin.",
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error, next } = await searchParams;
  const configured = readSupabasePublicConfig(process.env) !== null;
  const message = !configured
    ? "Bu ortamda giriş henüz bağlı değil."
    : typeof error === "string"
      ? errorMessages[error]
      : undefined;

  return (
    <PageContainer className="pt-8 pb-14 sm:pt-12">
      <Panel className="mx-auto max-w-[68rem]">
        <div className="grid lg:grid-cols-2">
          <div className="flex flex-col justify-between gap-12 px-5 py-9 sm:px-10 sm:py-12">
            <LogoMark className="size-14" />
            <div>
              <h1 className="display-lg font-normal">Tekrar hoş geldiniz</h1>
              <p className="mt-4 max-w-sm text-[1.0625rem] text-[#454b55]">
                Sizi bekleyen konuşmalara, bağlamı hazır şekilde kaldığınız
                yerden devam edin.
              </p>
            </div>
          </div>
          <div className="rounded-card border-line bg-paper border p-6 sm:p-10">
            <form action={login} className="space-y-5">
              {typeof next === "string" ? (
                <input type="hidden" name="next" value={next} />
              ) : null}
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
              <TextField
                id="email"
                name="email"
                type="email"
                label="İş e-postası"
                autoComplete="username"
                required
              />
              <PasswordInput
                id="password"
                name="password"
                label="Şifre"
                toggleLabel="Şifreyi"
              />
              <p className="-mt-2 text-right text-sm">
                <Link
                  href="/forgot-password"
                  className="text-ink inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                >
                  Şifremi unuttum
                </Link>
              </p>
              <SubmitButton
                label="Giriş yap"
                pendingLabel="Giriş yapılıyor…"
                disabled={!configured}
                className="w-full"
              />
            </form>
            <div className="border-line mt-8 space-y-1 border-t pt-6">
              <p className="text-body">
                Cael’de yeni misiniz?{" "}
                <Link
                  href={routes.startFree}
                  className="text-ink inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                >
                  Demo planlayın
                </Link>
              </p>
              <p className="text-body">
                Giriş yapamıyor musunuz?{" "}
                <Link
                  href="/support"
                  className="text-ink inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                >
                  Destek sayfasına gidin
                </Link>
              </p>
            </div>
          </div>
        </div>
      </Panel>
    </PageContainer>
  );
}
