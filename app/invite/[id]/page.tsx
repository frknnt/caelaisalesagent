import { redirect } from "next/navigation";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { PageContainer } from "@/components/layout/PageContainer";
import { acceptInvitation } from "@/lib/auth/actions";
import { pageMetadata } from "@/lib/site/metadata";
import { createClient } from "@/lib/supabase/server";

export const metadata = pageMetadata({
  title: "Ekip daveti",
  description: "Cael çalışma alanı davetini kabul edin.",
  path: "/invite",
  noIndex: true,
});
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function InvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  if (!UUID.test(id)) redirect("/app");
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user)
    redirect(`/login?next=${encodeURIComponent(`/invite/${id}`)}`);
  const accept = acceptInvitation.bind(null, id);

  return (
    <PageContainer width="text" className="pt-16 pb-24">
      <section className="border-line bg-paper rounded-[1.5rem] border p-7">
        <h1 className="display-sm">Ekip daveti</h1>
        <p className="text-body mt-3">
          Bir Cael çalışma alanına davet edildiniz. Davet yalnız davet edilen
          e-posta adresiyle ({data.user.email}) kabul edilebilir.
        </p>
        {error ? (
          <p role="alert" className="mt-4 text-sm text-red-700">
            Bu davet geçersiz, süresi dolmuş, geri alınmış veya başka bir
            e-posta adresine gönderilmiş. Daveti gönderen kişiden yenisini
            isteyin.
          </p>
        ) : null}
        <form action={accept} className="mt-6">
          <SubmitButton
            label="Daveti kabul et"
            pendingLabel="Kabul ediliyor…"
          />
        </form>
      </section>
    </PageContainer>
  );
}
