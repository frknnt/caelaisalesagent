import { PageContainer } from "@/components/layout/PageContainer";
import { pageMetadata } from "@/lib/site/metadata";

import { LinkSession } from "./LinkSession";

export const metadata = pageMetadata({
  title: "Bağlantı doğrulanıyor",
  description: "Cael e-posta bağlantınız doğrulanıyor.",
  path: "/auth/confirm",
  noIndex: true,
});

/** Landing page of invite and password links; see LinkSession. */
export default function ConfirmPage() {
  return (
    <PageContainer width="text" className="pt-16 pb-24">
      <section className="border-line bg-paper rounded-[1.5rem] border p-7">
        <h1 className="display-sm">Giriş bağlantısı</h1>
        <LinkSession />
      </section>
    </PageContainer>
  );
}
