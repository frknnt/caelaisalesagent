import { PageHero } from "@/components/layout/PageHero";
import { StaggerGrid } from "@/components/motion/StaggerGrid";
import {
  Block,
  BlockHeader,
  ChevronLink,
  Index,
  Tile,
} from "@/components/spartan/Spartan";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "Kariyer",
  description:
    "Cael’de nasıl çalıştığımız ve açık pozisyon yokken kendinizi nasıl tanıtabileceğiniz.",
  path: "/careers",
});

const ways = [
  {
    title: "Küçük, bitmiş parçalar",
    description:
      "Her seferinde tek bir şey yayınlarız; bitti sayılmadan önce çalıştığını kanıtlayan testlerle.",
  },
  {
    title: "Sade yazı",
    description:
      "Kararlar yazılı tutulur. İddialar kanıtla gelir ya da hiç yer almaz.",
  },
  {
    title: "Karşı taraftaki insana özen",
    description:
      "Her özellik temsilcinin olduğu kadar ziyaretçinin gözünden de değerlendirilir.",
  },
];

export default function CareersPage() {
  return (
    <>
      <PageHero
        eyebrow="Kariyer"
        before="Önemli Konuşmalar"
        after="Üzerinde Çalışın"
        description="Şu an listelenmiş açık pozisyon yok. Çalışma şeklimiz size uygunsa yine de kendinizi tanıtın."
      >
        <ChevronLink href="/contact?topic=careers">
          Kendinizi tanıtın
        </ChevronLink>
      </PageHero>
      <Block labelledBy="ways-heading" className="pb-16">
        <BlockHeader
          eyebrow="Nasıl çalışıyoruz"
          id="ways-heading"
          title="İlk haftanızda fark edeceğiniz üç alışkanlık"
        />
        <StaggerGrid className="mt-14 grid gap-x-8 gap-y-12 md:grid-cols-3">
          {ways.map((item, index) => (
            <div key={item.title} className="h-full">
              <Tile className="h-full">
                <Index value={index + 1} />
                <h3 className="mt-8 text-xl font-medium tracking-[-0.02em]">
                  {item.title}
                </h3>
                <p className="text-body mt-2 leading-relaxed">
                  {item.description}
                </p>
              </Tile>
            </div>
          ))}
        </StaggerGrid>
      </Block>
    </>
  );
}
