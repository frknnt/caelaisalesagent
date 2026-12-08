import { Clock, MessageCircle, ShieldCheck } from "lucide-react";

import { ContactForm } from "@/components/forms/ContactForm";
import { PageContainer } from "@/components/layout/PageContainer";
import { Eyebrow } from "@/components/spartan/Spartan";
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
    <PageContainer className="pt-10 pb-16 sm:pt-14">
      <Eyebrow>{initialTopic === "demo" ? "Demo" : "İletişim"}</Eyebrow>
      <div className="mt-12 grid gap-14 lg:mt-16 lg:grid-cols-[1fr_1.3fr] lg:gap-20">
        <div>
          <h1 className="max-w-[12ch] text-[clamp(2.75rem,1.6rem+4.4vw,5.5rem)] leading-[1] font-medium tracking-[-0.05em] text-balance text-[#141517]">
            {initialTopic === "demo" ? "Demo planlayın" : "Ekiple konuşun"}
          </h1>
          <p className="text-body mt-6 max-w-[30rem] text-[1.0625rem] leading-relaxed sm:text-lg">
            {initialTopic === "demo"
              ? "Cael’in sizinkine benzer bir konuşmayı nasıl yönettiğini görün, sonra karar verin."
              : "Planlar, entegrasyonlar, güvenlik veya hesabınızla ilgili sorular."}
          </p>
          <ul className="mt-12 border-t border-[#d5d7db]">
            {notes.map(({ icon: Icon, title, description }) => (
              <li
                key={title}
                className="flex gap-4 border-b border-[#d5d7db] py-5"
              >
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#141517] text-white">
                  <Icon className="size-[1.125rem]" strokeWidth={1.9} />
                </span>
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="text-body block">{description}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="border-t-2 border-[#141517] pt-8">
          <ContactForm
            key={initialTopic || "none"}
            initialTopic={initialTopic}
          />
        </div>
      </div>
    </PageContainer>
  );
}
