import { Dunes } from "@/components/landing/GlassCards";
import { PageHero } from "@/components/layout/PageHero";
import { Reveal } from "@/components/motion/Reveal";
import { MessageBubble } from "@/components/product/MessageBubble";
import {
  Block,
  BlockHeader,
  BlockTitle,
  Eyebrow,
  Index,
} from "@/components/spartan/Spartan";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "Hakkımızda",
  description:
    "Cael AI Sales Agent’ı neden geliştirdiğimiz ve kendimize koyduğumuz kurallar.",
  path: "/about",
});

const beliefs = [
  {
    title: "Bir ajan kendini tanıtmalı",
    description:
      "İnsanlar bir yazılımla konuştuklarını bilmeyi hak eder. Cael bunu ilk mesajında söyler.",
  },
  {
    title: "Ticari bilgilerin bir sahibi olmalı",
    description:
      "Fiyat, iskonto ve uygunluk sizin sistemlerinize ve ekibinize aittir. Ajan bunları okur ya da susar.",
  },
  {
    title: "En iyi yanıt bazen bir insandır",
    description:
      "Devretmek bir başarısızlık değildir. Bir konuşmanın ilişkiye dönüştüğü andır.",
  },
  {
    title: "Durum dürüstçe gösterilmeli",
    description:
      "Bir şey hâlâ geliştiriliyorsa, hâlâ geliştirildiğini yazarız.",
  },
];

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="Hakkımızda"
        before="Sınırlarını Bilen"
        after="Satış Yardımı"
        description="Cael, satışı bir soruyla başlayan ekipler için geliştirilmiş bağımsız, web öncelikli bir üründür."
      />
      <Block labelledBy="why-heading">
        <Eyebrow>01 · Neden</Eyebrow>
        <div className="mt-12 grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
          <Reveal>
            <BlockTitle id="why-heading">Bunu neden geliştiriyoruz</BlockTitle>
            <p className="text-body mt-6 max-w-[32rem] text-[1.0625rem] leading-relaxed">
              İyi adaylar kimse yanıt vermeyince gider. Temsilciler, bir yerde
              zaten yanıtlanmış sorulara saatler harcar. Çoğu sohbet aracı ilk
              sorunu, ikincisini büyüterek çözer.
            </p>
            <p className="text-body mt-4 max-w-[32rem] text-[1.0625rem] leading-relaxed">
              Cael ilk yanıtı verir, kaynağını gösterir ve konuşmayı bağlamıyla
              birlikte devreder. Karar her zaman ekibinizde kalır.
            </p>
          </Reveal>
          <div
            role="img"
            aria-label="Örnek: bir ziyaretçi indirim ister; ajan buna bir insanın karar verdiğini söyleyip bir temsilciyi dahil eder, temsilci yanıt verir."
            className="relative isolate flex flex-col justify-center gap-3 overflow-hidden rounded-[1.5rem] bg-[#141517] px-5 py-12 sm:px-12 sm:py-16"
          >
            <Dunes variant={1} />
            <MessageBubble from="visitor">
              Bize indirim yapabilir misiniz?
            </MessageBubble>
            <MessageBubble from="agent" className="[&>div]:bg-paper">
              Ben bir yapay zekâ ajanıyım, bu benim vereceğim bir karar değil.
              Yanıtlayabilecek olan Deniz’i dahil edebilirim.
            </MessageBubble>
            <MessageBubble from="rep">
              Merhaba, ben Deniz. Seve seve konuşalım.
            </MessageBubble>
          </div>
        </div>
      </Block>
      <Block labelledBy="beliefs-heading">
        <BlockHeader
          eyebrow="02 · İlkeler"
          id="beliefs-heading"
          title="Kendimize koyduğumuz kurallar"
          description="Ürünü bu sınırların içinde geliştiriyoruz; hiçbiri ayarla kapatılamaz."
        />
        <dl className="mt-14 border-t border-[#d5d7db]">
          {beliefs.map((item, index) => (
            <div
              key={item.title}
              className="grid gap-3 border-b border-[#d5d7db] py-8 lg:grid-cols-[4rem_1fr_1.3fr] lg:gap-10"
            >
              <Index value={index + 1} />
              <dt className="text-xl font-medium tracking-[-0.02em]">
                {item.title}
              </dt>
              <dd className="text-body text-[1.0625rem] leading-relaxed">
                {item.description}
              </dd>
            </div>
          ))}
        </dl>
      </Block>
    </>
  );
}
