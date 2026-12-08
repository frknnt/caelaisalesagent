import { Clock, MessageCircle, ShieldCheck } from "lucide-react";

import { ContactForm } from "@/components/forms/ContactForm";
import { PageContainer } from "@/components/layout/PageContainer";

import { isContactTopic } from "@/lib/leads/validation";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "İletişim",
  description:
    "Demo planlayın ya da Cael AI Sales Agent planları, entegrasyonları, güvenliği veya desteği hakkında soru sorun.",
  path: "/contact",
});

interface ContactPageProps {
  searchParams: Promise<{ topic?: string | string[] }>;
}

const notes = [
  {
    icon: MessageCircle,
    title: "Bir insan yanıtlar",
    description: "Bu form bir ajana değil, ekibe gider.",
  },
  {
    icon: Clock,
    title: "Demolar sizin senaryonuza göre",
    description: "İyileştirmek istediğiniz bir konuşmayı bize anlatın.",
  },
  {
    icon: ShieldCheck,
    title: "Yalnız gerekenler",
    description: "Lütfen şifre ve müşteri kayıtlarını eklemeyin.",
  },
];

export default async function ContactPage({ searchParams }: ContactPageProps) {
  const { topic } = await searchParams;
  const initialTopic = isContactTopic(topic) ? topic : "";

  return (
    <PageContainer className="pt-10 pb-16 sm:pt-14 lg:pb-24">
      <div className="mt-6 grid gap-10 lg:grid-cols-[1fr_1.25fr] lg:gap-14">
        <div>
          <h1 className="max-w-[14ch] text-[clamp(2.25rem,1.3rem+3vw,3.75rem)] leading-[1.08] font-medium tracking-[-0.035em] text-balance text-[#14161a]">
            {initialTopic === "demo" ? "Demo planlayın" : "Ekiple konuşun"}
          </h1>
          <p className="mt-5 max-w-[30rem] text-[0.9375rem] leading-relaxed text-[#5d6168] sm:text-base">
            {initialTopic === "demo"
              ? "Cael’in sizinkine benzer bir konuşmayı nasıl yönettiğini görün, sonra karar verin."
              : "Planlar, entegrasyonlar, güvenlik veya hesabınızla ilgili sorular."}
          </p>
          <ul className="mt-10 space-y-3">
            {notes.map(({ icon: Icon, title, description }) => (
              <li
                key={title}
                className="flex gap-4 rounded-[1.25rem] bg-[#f6f6f7] p-4"
              >
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#14161a] ring-1 ring-black/[0.06]">
                  <Icon className="size-[1.125rem]" strokeWidth={1.9} />
                </span>
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="block text-[0.875rem] text-[#5d6168]">
                    {description}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-[1.5rem] bg-white p-6 shadow-[0_24px_48px_-32px_rgb(16_18_20/0.35)] ring-1 ring-black/[0.06] sm:p-8">
          <ContactForm
            key={initialTopic || "none"}
            initialTopic={initialTopic}
          />
        </div>
      </div>
    </PageContainer>
  );
}
