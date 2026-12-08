import { StartFreeForm } from "@/components/forms/StartFreeForm";
import { PageHero } from "@/components/layout/PageHero";
import {
  Block,
  BlockHeader,
  Eyebrow,
  Index,
} from "@/components/spartan/Spartan";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "Ücretsiz Başla",
  description:
    "İlk yapay zekâ satış ajanınızın ne yapacağını ve nerede başlayacağını seçin, çalışma alanınızı talep edin.",
  path: "/start-free",
});

const nextSteps = [
  {
    title: "Talebinizi inceleriz",
    description: "Cael erken erişimdeyken erişim davetle verilir.",
  },
  {
    title: "Çalışma alanı daveti alırsınız",
    description: "Davet iş e-postanıza gider ve yedi gün geçerlidir.",
  },
  {
    title: "Kurar ve test edersiniz",
    description:
      "Onaylı kaynaklar ekleyin ve önizlemede gerçek soruları deneyin.",
  },
];

export default function StartFreePage() {
  return (
    <>
      <PageHero
        eyebrow="Ücretsiz başla"
        before="İlk Satış Ajanınızı"
        after="Kurun"
        description="Bir görev ve bir kanal seçin. Kredi kartı gerekmez."
      />
      <Block label="Kayıt formu" innerClassName="pt-0 sm:pt-0 lg:pt-0">
        <Eyebrow>01 · Kurulum</Eyebrow>
        <div className="mx-auto mt-10 max-w-4xl">
          <StartFreeForm />
        </div>
      </Block>
      <Block labelledBy="next-heading">
        <BlockHeader
          id="next-heading"
          eyebrow="02 · Sonraki adımlar"
          title="Sırada ne var"
        />
        <ol className="mt-14 grid gap-x-8 gap-y-12 md:grid-cols-3">
          {nextSteps.map((step, index) => (
            <li key={step.title} className="border-t border-[#d5d7db] pt-6">
              <Index value={index + 1} />
              <h3 className="mt-8 text-xl font-medium tracking-[-0.02em]">
                {step.title}
              </h3>
              <p className="text-body mt-2 leading-relaxed">
                {step.description}
              </p>
            </li>
          ))}
        </ol>
      </Block>
    </>
  );
}
