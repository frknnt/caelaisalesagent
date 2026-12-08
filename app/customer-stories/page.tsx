import { PageHero } from "@/components/layout/PageHero";
import { StaggerGrid } from "@/components/motion/StaggerGrid";
import { Block, BlockHeader, Index } from "@/components/spartan/Spartan";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "Müşteri Hikâyeleri",
  description:
    "Cael’in müşteri hikâyelerini nasıl yayınladığı; ajanslar, üreticiler ve eğitim ekipleri için örnek senaryolarla.",
  path: "/customer-stories",
});

const scenarios = [
  {
    audience: "Ajans",
    title: "Çok müşteri, tek temsilci ekibi",
    situation:
      "Her müşterinin sitesindeki ziyaretçiler mesai dışında kapsam ve takvim soruyor.",
    agent:
      "O müşterinin onaylı sayfalarından yanıt verir, hedefleri ve tarihleri sorar, her çalışma alanını ayrı tutar.",
    handoff: "Özel kapsam soruları bir özetle hesap sorumlusuna gider.",
  },
  {
    audience: "B2B üretici",
    title: "Tekliften önce teknik sorular",
    situation:
      "Alıcılar satışla konuşmadan önce ürünün şartnamelerine uyup uymadığını bilmek ister.",
    agent:
      "Teknik föylerden yanıt verir, şartnameyi toplar ve uygunluğu bağlı sistemden okur.",
    handoff: "Fiyat ve hacim koşulları her zaman bir temsilciye gider.",
  },
  {
    audience: "Eğitim",
    title: "Kayıt dönemi, her akşam",
    situation:
      "Adaylar programları gece karşılaştırır ve bir danışmanla görüşme ayarlamak ister.",
    agent:
      "Programları onaylı sayfalardan anlatır ve danışmanın takviminden saat önerir.",
    handoff: "Uygunluk kararları kayıt ekibinde kalır.",
  },
];

export default function CustomerStoriesPage() {
  return (
    <>
      <PageHero
        eyebrow="Müşteri hikâyeleri"
        before="İnanmaya Değer"
        after="Hikâyeler"
        description="Bir müşteri hikâyesini yalnız müşteri onayladığında ve rakamlar doğrulanabildiğinde yayınlarız. Henüz yayınlanmış hikâye yok; bunun yerine örnek senaryolar var."
      />
      <Block labelledBy="scenarios-heading">
        <BlockHeader
          eyebrow="Örnek senaryolar"
          id="scenarios-heading"
          title="Cael’in nasıl kullanılmak üzere tasarlandığı"
          description="Müşteri sonuçları değil, ürünün tasarım amacını gösteren örnekler."
        />
        <StaggerGrid className="mt-14 grid gap-x-8 gap-y-14 lg:grid-cols-3">
          {scenarios.map((scenario, index) => (
            <article
              key={scenario.title}
              className="flex h-full flex-col border-t border-[#d5d7db] pt-6"
            >
              <div className="flex items-center justify-between gap-3 font-mono text-xs tracking-[0.08em] text-[#7b7f87] uppercase">
                <span className="text-[#3c3f46]">{scenario.audience}</span>
                <span className="flex items-center gap-3">
                  Örnek
                  <Index value={index + 1} />
                </span>
              </div>
              <h3 className="mt-8 text-2xl leading-tight font-medium tracking-[-0.03em]">
                {scenario.title}
              </h3>
              <dl className="mt-8 space-y-6">
                <div>
                  <dt className="font-mono text-xs tracking-[0.08em] text-[#3c3f46] uppercase">
                    Durum
                  </dt>
                  <dd className="text-body mt-1.5 leading-relaxed">
                    {scenario.situation}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-xs tracking-[0.08em] text-[#3c3f46] uppercase">
                    Ajanın yaptığı
                  </dt>
                  <dd className="text-body mt-1.5 leading-relaxed">
                    {scenario.agent}
                  </dd>
                </div>
                <div className="rounded-[1.25rem] bg-[#141517] p-5 text-white">
                  <dt className="font-mono text-xs tracking-[0.08em] text-white/60 uppercase">
                    İnsanın karar verdiği
                  </dt>
                  <dd className="mt-1.5 leading-relaxed">{scenario.handoff}</dd>
                </div>
              </dl>
            </article>
          ))}
        </StaggerGrid>
      </Block>
    </>
  );
}
