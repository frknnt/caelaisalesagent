import { ArrowUpRight, BookOpen, Newspaper, Users } from "lucide-react";
import Link from "next/link";

import { ArticleCard } from "@/components/content/ArticleCard";
import { Dunes } from "@/components/landing/GlassCards";
import { PageHero } from "@/components/layout/PageHero";
import { StaggerGrid } from "@/components/motion/StaggerGrid";
import { Block, BlockHeader, Eyebrow } from "@/components/spartan/Spartan";
import { guides } from "@/data/articles";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "Kaynaklar",
  description:
    "Cael ile yayına alma, nitelendirme, devretme ve izin yönetimi için rehberler ve dokümantasyon.",
  path: "/resources",
});

const destinations = [
  {
    href: "/blog",
    icon: Newspaper,
    title: "Blog",
    description:
      "Satış konuşmaları, güvenlik sınırları ve devretme üzerine kısa yazılar.",
  },
  {
    href: "/customer-stories",
    icon: Users,
    title: "Müşteri hikâyeleri",
    description: "Nasıl yayınladığımız ve örnek senaryolar.",
  },
];

export default function ResourcesPage() {
  return (
    <>
      <PageHero
        eyebrow="Kaynaklar"
        before="İyi Bir Başlangıç İçin"
        after="Gereken Her Şey"
        description="Gerçek müşterilerin karşısına yapay zekâ ajanı koyan ekipler için pratik rehberler."
      />

      <Block label="Başlangıç noktaları" innerClassName="pt-0 sm:pt-0 lg:pt-0">
        <Eyebrow>01 · Başlangıç</Eyebrow>
        <div className="mt-10 grid gap-10 lg:grid-cols-[1.5fr_1fr] lg:gap-16">
          <Link
            href="/resources/documentation"
            className="group relative isolate flex min-h-80 flex-col justify-between overflow-hidden rounded-[1.5rem] bg-[#141517] p-8 text-white sm:p-12"
          >
            <Dunes variant={1} />
            <span className="inline-flex size-12 items-center justify-center rounded-xl bg-white text-[#141517]">
              <BookOpen className="size-6" strokeWidth={1.8} />
            </span>
            <span>
              <span className="flex items-center gap-3 text-[clamp(2rem,1.3rem+2.4vw,3.25rem)] leading-[1.06] font-medium tracking-[-0.04em]">
                Dokümantasyon
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-7 transition-transform duration-300 group-hover:translate-x-1 group-hover:-translate-y-1"
                />
              </span>
              <span className="mt-3 block max-w-md text-[1.0625rem] text-white/70">
                Temel kavramlar, roller, davetler, devretme ve bugün nelerin
                kullanılabildiği.
              </span>
            </span>
          </Link>
          <div className="flex flex-col">
            {destinations.map(({ href, icon: Icon, title, description }) => (
              <Link
                key={href}
                href={href}
                className="group flex items-start gap-5 border-t border-[#d5d7db] py-7 transition-colors duration-300 last:border-b hover:border-[#141517]"
              >
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#141517] text-white">
                  <Icon className="size-5" strokeWidth={1.9} />
                </span>
                <span className="flex-1">
                  <span className="block text-xl font-medium tracking-[-0.02em]">
                    {title}
                  </span>
                  <span className="text-body mt-1 block">{description}</span>
                </span>
                <ArrowUpRight
                  className="size-5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </div>
      </Block>

      <Block labelledBy="guides-heading">
        <BlockHeader
          eyebrow="02 · Rehberler"
          id="guides-heading"
          title="Rehberler"
          description="Sırayla okuyun ya da takıldığınız yerden başlayın."
        />
        <StaggerGrid className="mt-12 grid gap-x-8 gap-y-12 md:grid-cols-2">
          {guides.map((guide) => (
            <div key={guide.slug} className="grid">
              <ArticleCard article={guide} basePath="/resources" />
            </div>
          ))}
        </StaggerGrid>
      </Block>
    </>
  );
}
