import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { requirePlatformStaff } from "@/lib/platform/guard";
import { safeAdminNext } from "@/lib/platform/validation";
import { createClient } from "@/lib/supabase/server";

import { CodeForm, EnrollForm } from "./MfaForms";

export const metadata: Metadata = { title: "İki adımlı doğrulama" };
export const dynamic = "force-dynamic";

export default async function AdminMfaPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const next = safeAdminNext((await searchParams).next);
  const context = await requirePlatformStaff("/admin/mfa");
  if (context.mfa) redirect(next);
  const client = await createClient();
  const { data } = await client.auth.mfa.listFactors();
  const factor = (data?.totp ?? []).find((item) => item.status === "verified");
  return (
    <section
      aria-labelledby="mfa-title"
      className="mx-auto max-w-lg rounded-2xl border border-line bg-paper p-6 sm:p-8"
    >
      <h1
        id="mfa-title"
        className="text-2xl font-semibold tracking-tight text-ink"
      >
        İki adımlı doğrulama
      </h1>
      <p className="mt-2 mb-6 text-body">
        Yönetim paneli tüm müşterilerin hesap bilgilerine erişir. Devam etmek
        için{" "}
        {factor
          ? "doğrulayıcı uygulamanızdaki kodu girin."
          : "bir doğrulayıcı uygulaması kurun. Bu adım bir kez yapılır."}
      </p>
      {factor ? (
        <CodeForm factorId={factor.id} next={next} />
      ) : (
        <EnrollForm next={next} />
      )}
    </section>
  );
}
