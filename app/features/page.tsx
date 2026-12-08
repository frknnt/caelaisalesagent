import { Bot, UserRoundCheck } from "lucide-react";
import type { ReactNode } from "react";

import { FeaturesToc } from "@/components/features/FeaturesToc";
import { Reveal } from "@/components/motion/Reveal";
import { AnalyticsCard } from "@/components/product/AnalyticsCard";
import { Avatar } from "@/components/product/Avatar";
import { MeetingCard } from "@/components/product/MeetingCard";
import { MessageBubble } from "@/components/product/MessageBubble";
import { PipelineMockup } from "@/components/product/PipelineMockup";
import { QualificationMockup } from "@/components/product/QualificationMockup";
import { AgentModeTabs } from "@/components/ui/AgentModeTabs";
import {
  featureSections,
  featuresIntro,
  guardrails,
  guardrailsSection,
  modesSection,
} from "@/data/features";
import { cn } from "@/lib/cn";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "Özellikler",
  description:
    "Cael’in nasıl yanıt verdiğini, nitelendirdiğini, takip ettiğini, toplantı ayarladığını ve konuşmaları satış ekibinize devrettiğini görün.",
  path: "/features",
});

/** Example conversations below use sample data only. */
function AnswerVisual() {
  return (
    <div className="border-line bg-paper shadow-float space-y-3 rounded-[1.75rem] border p-5">
      <p className="text-body flex items-center gap-2 text-sm">
        <Bot className="size-4" aria-hidden="true" />
        Yapay zekâ ajanı Cael ile konuşuyorsunuz
      </p>
      <MessageBubble from="visitor">
        Bu çeyrekte 40 temsilciye açabilir miyiz?
      </MessageBubble>
      <MessageBubble from="agent" source="Kurulum rehberi">
        Evet. Ekipler tek kanalla başlar, sonra diğerlerini ekler.
      </MessageBubble>
      <MessageBubble from="visitor">Kurumsal fiyat ne kadar?</MessageBubble>
      <MessageBubble from="agent">
        Bu bilgi onaylı kaynaklarımda yok. Sizi fiyatı netleştirebilecek bir
        temsilciye bağlayabilirim.
      </MessageBubble>
    </div>
  );
}

function FollowUpVisual() {
  return (
    <div className="space-y-3">
      <div className="border-line bg-paper shadow-float space-y-3 rounded-[1.75rem] border p-5">
        <MessageBubble from="agent">
          Geçen hafta kurulum süresini sormuştunuz. Bir temsilcimizle görüşmek
          isterseniz şu saatler boş:
        </MessageBubble>
        <div className="flex flex-wrap gap-2 pl-1">
          {["Per, 14:00", "Cum, 10:30"].map((slot) => (
            <span
              key={slot}
              className="border-line rounded-full border px-3.5 py-1.5 text-sm font-medium"
            >
              {slot}
            </span>
          ))}
        </div>
        <MessageBubble from="visitor">Perşembe 14:00 olsun.</MessageBubble>
      </div>
      <MeetingCard />
    </div>
  );
}

function HandoffVisual() {
  return (
    <div className="border-line bg-paper shadow-float space-y-3 rounded-[1.75rem] border p-5">
      <MessageBubble from="visitor">
        Sözleşme koşullarını bir yetkiliyle konuşmak istiyorum.
      </MessageBubble>
      <MessageBubble from="agent">
        Sizi bir temsilciye bağlıyorum. Bu yazışmayı görecek, baştan anlatmanız
        gerekmeyecek.
      </MessageBubble>
      <p className="text-body flex items-center justify-center gap-2 py-1 text-sm">
        <UserRoundCheck className="size-4" aria-hidden="true" />
        Jonas O. konuşmayı devraldı · Ajan sessizde
      </p>
      <div className="flex items-end gap-2.5">
        <MessageBubble from="rep" className="flex-1">
          Merhaba, konuşmanızı okudum. Koşulları birlikte netleştirelim.
        </MessageBubble>
        <Avatar initials="JO" tone="amber" className="size-9 text-xs" />
      </div>
    </div>
  );
}

const visuals: Record<string, { node: ReactNode; label: string }> = {
  yanitlar: {
    node: <AnswerVisual />,
    label:
      "Örnek sohbet: ajan onaylı kaynağı gösterip yanıt veriyor, kaynağında olmayan fiyat sorusunda tahmin yürütmeyip temsilciye bağlamayı öneriyor.",
  },
  nitelendirme: {
    node: <QualificationMockup />,
    label:
      "Örnek lead skoru 86: uygunluk 30, ihtiyaç 26, zamanlama 30; bütçe konuşulmadı.",
  },
  takip: {
    node: <FollowUpVisual />,
    label:
      "Örnek takip mesajı: ajan iki boş saat öneriyor, ziyaretçi perşembe 14:00'ü seçiyor ve görüşme ayarlanıyor.",
  },
  devir: {
    node: <HandoffVisual />,
    label:
      "Örnek devir: ziyaretçi yetkili istiyor, temsilci konuşmayı devralıyor ve ajan susuyor.",
  },
  pipeline: {
    node: <PipelineMockup />,
    label:
      "Üç aşamalı örnek pipeline: yapay zekâ ajanındaki yeni lead’ler, temsilcideki bir nitelikli lead ve temsilcilerdeki iki fırsat.",
  },
  icgoruler: {
    node: <AnalyticsCard />,
    label:
      "Lead’lerin bir haftada sorduğu konuların örnek grafiği: fiyat ve koşullar 31, entegrasyonlar 24, kurulum süresi 17, güvenlik incelemesi 11.",
  },
};

/** Visuals too wide for half a row sit under the text instead. */
const wideVisuals = new Set(["pipeline"]);

function SectionShell({
  id,
  first = false,
  children,
}: {
  id: string;
  first?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn(
        "scroll-mt-28 py-14 sm:py-16 lg:scroll-mt-32 lg:py-20",
        first ? "pt-0 sm:pt-0 lg:pt-0" : "border-t border-[#e4e5e8]",
      )}
    >
      {children}
    </section>
  );
}

function SectionText({
  id,
  title,
  description,
}: {
  id: string;
  title: string;
  description: string;
}) {
  return (
    <>
      <h2
        id={`${id}-title`}
        className="max-w-[16ch] text-[clamp(1.75rem,1.4rem+1.2vw,2.375rem)] leading-[1.12] font-medium tracking-[-0.03em]"
      >
        {title}
      </h2>
      <p className="text-body mt-5 max-w-[34rem] text-[1.0625rem] leading-relaxed">
        {description}
      </p>
    </>
  );
}

export default function FeaturesPage() {
  const toc = [
    ...featureSections.map(({ id, nav }) => ({ id, nav })),
    { id: modesSection.id, nav: modesSection.nav },
    { id: guardrailsSection.id, nav: guardrailsSection.nav },
  ];

  return (
    <>
      <div className="mx-auto max-w-[86rem] px-6 sm:px-10 lg:px-12">
        <header className="pt-12 pb-10 sm:pt-16 lg:pt-20 lg:pb-14">
          <h1 className="text-[clamp(2.5rem,1.8rem+2.6vw,4rem)] leading-none font-medium tracking-[-0.04em]">
            Özellikler
          </h1>
          <p className="text-body mt-6 max-w-[46rem] text-[1.0625rem] leading-relaxed sm:text-lg">
            {featuresIntro}
          </p>
        </header>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-10 pb-16 lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-16 lg:pb-24">
          <aside>
            <FeaturesToc items={toc} />
          </aside>

          <div>
            {featureSections.map((section, index) => {
              const visual = visuals[section.id];
              return (
                <SectionShell
                  key={section.id}
                  id={section.id}
                  first={index === 0}
                >
                  <div
                    className={cn(
                      "grid gap-10",
                      !wideVisuals.has(section.id) &&
                        "xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] xl:gap-14",
                    )}
                  >
                    <div>
                      <SectionText
                        id={section.id}
                        title={section.title}
                        description={section.description}
                      />
                      <dl className="mt-8 max-w-[34rem] border-t border-[#e4e5e8]">
                        {section.items.map((item) => (
                          <div
                            key={item.title}
                            className="border-b border-[#e4e5e8] py-4"
                          >
                            <dt className="font-medium">{item.title}</dt>
                            <dd className="text-body mt-1 text-[0.9375rem] leading-relaxed">
                              {item.description}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                    {visual ? (
                      <Reveal>
                        <div
                          role="img"
                          aria-label={visual.label}
                          className="rounded-[1.75rem] bg-[#f3f4f6] p-3 sm:p-5"
                        >
                          {visual.node}
                        </div>
                      </Reveal>
                    ) : null}
                  </div>
                </SectionShell>
              );
            })}

            <SectionShell id={modesSection.id}>
              <SectionText
                id={modesSection.id}
                title={modesSection.title}
                description={modesSection.description}
              />
              <div className="mt-10">
                <AgentModeTabs />
              </div>
            </SectionShell>

            <SectionShell id={guardrailsSection.id}>
              <SectionText
                id={guardrailsSection.id}
                title={guardrailsSection.title}
                description={guardrailsSection.description}
              />
              <dl className="mt-10 grid gap-x-10 border-t border-[#e4e5e8] sm:grid-cols-2 xl:grid-cols-3">
                {guardrails.map(({ icon: Icon, title, description }) => (
                  <div key={title} className="border-b border-[#e4e5e8] py-6">
                    <dt className="flex items-center gap-3 font-medium">
                      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#141517] text-white">
                        <Icon className="size-4" strokeWidth={1.9} />
                      </span>
                      {title}
                    </dt>
                    <dd className="text-body mt-3 text-[0.9375rem] leading-relaxed">
                      {description}
                    </dd>
                  </div>
                ))}
              </dl>
            </SectionShell>
          </div>
        </div>
      </div>
    </>
  );
}
