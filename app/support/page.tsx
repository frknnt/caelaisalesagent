import {
  ArrowUpRight,
  BookOpen,
  KeyRound,
  MessageCircle,
  Users,
} from "lucide-react";
import Link from "next/link";

import { FaqSection } from "@/components/home/FaqSection";
import { PageHero } from "@/components/layout/PageHero";
import { StaggerGrid } from "@/components/motion/StaggerGrid";
import {
  Block,
  BlockTitle,
  ChevronLink,
  Eyebrow,
  Index,
} from "@/components/spartan/Spartan";
import { supportFaq } from "@/data/faq";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "Destek",
  description:
    "Kurulum, devretme, davetler ve giriş hakkında yanıtlar bulun ya da Cael ekibine ulaşın.",
  path: "/support",
});

const topics = [
  {
    href: "/resources/launch-your-first-agent",
    icon: BookOpen,
    title: "Ajan kurun",
    description: "Boş bir çalışma alanından test edilmiş ilk ajana.",
  },
  {
    href: "/resources/design-a-human-handoff",
    icon: MessageCircle,
    title: "Devretmeleri yönetin",
    description: "Tetikleyiciler, özetler ve ziyaretçiye ne söylendiği.",
  },
  {
    href: "/resources/documentation",
    icon: Users,
    title: "Ekibinizi yönetin",
    description: "Roller, yetkiler ve davetler.",
  },
  {
    href: "/security",
    icon: KeyRound,
    title: "Erişim ve veri",
    description: "Kim neyi görebilir ve veriler nasıl ayrı kalır.",
  },
];

export default function SupportPage() {
  return (
    <>
      <PageHero
        eyebrow="Destek"
        before="Size Nasıl"
        after="Yardımcı Olabiliriz?"
        description="Bir konuyla ya da sık sorulan bir soruyla başlayın. İkisi de yardımcı olmazsa bize yazın."
      />
      <Block labelledBy="topics-heading" innerClassName="pt-0 sm:pt-0 lg:pt-0">
        <Eyebrow>Yardım konuları</Eyebrow>
        <h2 id="topics-heading" className="sr-only">
          Yardım konuları
        </h2>
        <StaggerGrid className="mt-10 grid gap-x-8 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
          {topics.map(({ href, icon: Icon, title, description }, index) => (
            <div key={href} className="grid">
              <Link
                href={href}
                className="group flex flex-col border-t border-[#d5d7db] pt-6 pb-8 transition-colors duration-300 hover:border-[#141517]"
              >
                <span className="flex items-center justify-between">
                  <span className="inline-flex size-11 items-center justify-center rounded-xl bg-[#141517] text-white">
                    <Icon className="size-5" strokeWidth={1.9} />
                  </span>
                  <Index value={index + 1} />
                </span>
                <span className="mt-8 flex items-center gap-2 text-xl font-medium tracking-[-0.02em]">
                  {title}
                  <ArrowUpRight
                    aria-hidden="true"
                    className="size-5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  />
                </span>
                <span className="text-body mt-2 block leading-relaxed">
                  {description}
                </span>
              </Link>
            </div>
          ))}
        </StaggerGrid>
      </Block>

      <FaqSection
        items={supportFaq}
        title="Sık sorulan sorular"
        description="Cael erken erişimde. Bugün nelerin kullanılabildiğini dokümantasyonda bulabilirsiniz."
        defaultOpen="first-agent"
      />

      <Block tone="dark" labelledBy="support-contact-heading">
        <Eyebrow tone="dark">Destek</Eyebrow>
        <div className="mt-12 grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-end lg:gap-16">
          <BlockTitle id="support-contact-heading">
            Hâlâ takıldınız mı?
          </BlockTitle>
          <div>
            <p className="max-w-[32rem] text-[1.0625rem] leading-relaxed text-white/70">
              Ne yapmaya çalıştığınızı ve bunun yerine ne olduğunu bize yazın.
              Lütfen mesajınıza şifre ve müşteri verisi eklemeyin.
            </p>
            <ChevronLink
              href="/contact?topic=support"
              tone="light"
              className="mt-8"
            >
              Destekle iletişime geçin
            </ChevronLink>
          </div>
        </div>
      </Block>
    </>
  );
}
