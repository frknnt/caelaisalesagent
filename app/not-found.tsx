import type { Metadata } from "next";

import { PageHero } from "@/components/layout/PageHero";
import { ChevronLink, TextLink } from "@/components/spartan/Spartan";

export const metadata: Metadata = { title: "Sayfa bulunamadı" };

export default function NotFound() {
  return (
    <div className="pb-20 sm:pb-32">
      <PageHero
        eyebrow="404"
        before="Bu Sayfa"
        after="Burada Değil"
        description="Adres yanlış olabilir ya da sayfa taşınmış olabilir. Devam etmek için iyi yerler şunlar."
      >
        <ChevronLink href="/">Ana sayfaya git</ChevronLink>
        <TextLink href="/support">Destek sayfası</TextLink>
      </PageHero>
    </div>
  );
}
