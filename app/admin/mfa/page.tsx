import type { Metadata } from "next";
import { KeyRound } from "lucide-react";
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
      className="mx-auto mt-4 max-w-lg rounded-[1.625rem] border border-line bg-paper p-6 shadow-card sm:mt-10 sm:p-8"
    >
      <span className="mb-5 grid size-12 place-items-center rounded-2xl bg-cael-soft text-cael-ink">
        <KeyRound aria-hidden="true" className="size-6" />
      </span>
      <h1
        id="mfa-title"
        className="font-display text-[1.75rem] leading-tight font-semibold tracking-tight text-ink"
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
