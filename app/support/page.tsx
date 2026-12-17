import Link from "next/link";

import { FaqSection } from "@/components/home/FaqSection";
import { PageContainer } from "@/components/layout/PageContainer";
import {
  Block,
  BlockTitle,
  ChevronLink,
} from "@/components/spartan/Spartan";
import { supportFaq } from "@/data/faq";
import { helpCategories } from "@/data/help-center";
import { pageMetadata } from "@/lib/site/metadata";

import { HelpCenterDirectory } from "./_components/HelpCenterDirectory";

export const metadata = pageMetadata({
  title: "Yardım Merkezi",
  description:
    "İlk kurulum, bilgi kaynakları, canlı sohbet devri, ekip ve güvenlik rehberleri ya da doğrudan Cael destek ekibi.",
  path: "/support",
});

export default function SupportPage() {
  return (
    <>
      <section
        aria-labelledby="help-center-title"
        className="border-line bg-mist/60 border-b pt-28 pb-12 sm:pt-32 sm:pb-16"
      >
        <PageContainer width="wide">
          <div className="mx-auto max-w-2xl text-center">
            <span className="border-line bg-paper text-body inline-flex rounded-full border px-3 py-1 text-xs font-semibold tracking-wide uppercase">
              Yardım Merkezi
            </span>
            <h1
              id="help-center-title"
              className="font-display mt-4 text-[2.25rem] leading-[1.1] font-semibold tracking-[-0.03em] sm:text-[3rem]"
            >
              Size nasıl yardımcı olabiliriz?
            </h1>
            <p className="text-body mt-3 text-base leading-relaxed sm:text-lg">
              İlk temsilcinizi kurmaktan canlı sohbet devrine, bilgi
              kaynaklarından ekip güvenliğine kadar tüm rehberler tek yerde.
            </p>
          </div>
        </PageContainer>
      </section>

      <section aria-label="Yardım rehberleri" className="py-12 sm:py-16">
        <PageContainer width="wide">
          <HelpCenterDirectory categories={helpCategories} />
        </PageContainer>
      </section>

      <FaqSection
        items={supportFaq}
        title="Sık sorulan sorular"
        description="Cael erken erişimde. Bugün nelerin kullanılabildiğini dokümantasyonda bulabilirsiniz."
        defaultOpen="first-agent"
      />

      <Block tone="dark" labelledBy="support-contact-heading">
        <div className="mt-12 grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-end lg:gap-16">
          <BlockTitle id="support-contact-heading">
            Hâlâ takıldınız mı?
          </BlockTitle>
          <div>
            <p className="max-w-[32rem] text-[1.0625rem] leading-relaxed text-white/70">
              Ne yapmaya çalıştığınızı ve bunun yerine ne olduğunu bize yazın.
              Lütfen mesajınıza şifre ve müşteri verisi eklemeyin.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <ChevronLink href="/contact?topic=support" tone="light">
                Destekle iletişime geçin
              </ChevronLink>
              <Link
                href="/resources/documentation"
                className="focus-ring inline-flex min-h-11 items-center rounded-full border border-white/20 px-5 text-sm font-semibold text-white transition hover:border-white/40"
              >
                Dokümantasyonu aç
              </Link>
            </div>
          </div>
        </div>
      </Block>
    </>
  );
}
