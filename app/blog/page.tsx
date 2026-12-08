import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { ArticleCard } from "@/components/content/ArticleCard";
import { Dunes } from "@/components/landing/GlassCards";
import {
  IndexedPageHeader,
  IndexedPageIntro,
  IndexedPageLayout,
  IndexedPageSection,
} from "@/components/layout/IndexedPage";
import { Reveal } from "@/components/motion/Reveal";
import { MessageBubble } from "@/components/product/MessageBubble";
import { posts } from "@/data/articles";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
  title: "Blog",
  description:
    "Satış konuşmaları, güvenlik sınırları, takip ve devretme üzerine kısa, pratik yazılar.",
  path: "/blog",
});

const toc = [
  { id: "one-cikan", nav: "Öne çıkan" },
  { id: "arsiv", nav: "Yazı arşivi" },
];

export default function BlogPage() {
  const [lead, ...rest] = posts;

  return (
    <>
      <IndexedPageHeader
        title="Blog"
        description="Neyi otomatikleştirmeli, neyi insanlara bırakmalı ve iyi bir satış konuşmasının gerçekten işe yaradığını nasıl anlamalı?"
      />

      <IndexedPageLayout items={toc}>
        <IndexedPageSection id="one-cikan" first>
          <IndexedPageIntro
            id="one-cikan"
            title="Öne çıkan yazı"
            description="Cael’i kullanan ekiplerin en sık karşılaştığı sorulardan biriyle başlayın."
          />
          {lead ? (
            <article className="group relative mt-10 grid min-w-0 items-center gap-10 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] xl:gap-14">
              <div>
                <div className="flex flex-wrap items-center gap-4 font-mono text-xs tracking-[0.08em] text-[#7b7f87] uppercase">
                  <span className="text-[#3c3f46]">{lead.category}</span>
                  <span>{lead.readingTime}</span>
                </div>
                <h3 className="mt-6 max-w-[18ch] text-[clamp(2rem,1.4rem+2vw,3.25rem)] leading-[1.06] font-medium tracking-[-0.04em] text-balance">
                  <Link
                    href={`/blog/${lead.slug}`}
                    className="rounded-lg after:absolute after:inset-0"
                  >
                    {lead.title}
                  </Link>
                </h3>
                <p className="text-body mt-6 max-w-[32rem] text-[1.0625rem] leading-relaxed">
                  {lead.description}
                </p>
                <span
                  aria-hidden="true"
                  className="mt-8 inline-flex items-center gap-2 font-medium underline decoration-[#141517]/30 underline-offset-[6px] group-hover:decoration-[#141517]"
                >
                  Yazıyı okuyun
                  <ArrowUpRight className="size-5 transition-[translate] duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </div>
              <Reveal>
                <div
                  aria-hidden="true"
                  className="relative isolate flex min-h-80 min-w-0 flex-col justify-center gap-3 overflow-hidden rounded-[1.75rem] bg-[#f3f4f6] p-3 sm:p-5"
                >
                  <div className="relative isolate flex min-h-72 flex-col justify-center gap-3 overflow-hidden rounded-[1.25rem] bg-[#141517] px-5 py-10 sm:px-10">
                    <Dunes variant={0} />
                    <MessageBubble from="visitor">
                      Bu bize ek iş çıkarır mı?
                    </MessageBubble>
                    <MessageBubble
                      from="agent"
                      source="Kurulum rehberi"
                      className="[&>div]:bg-paper [&_span]:bg-mist"
                    >
                      Kurulum tek bir sayfayla başlar. Ekibinizin ilk yapacağı
                      şey şu.
                    </MessageBubble>
                  </div>
                </div>
              </Reveal>
            </article>
          ) : (
            <p className="text-body mt-8">Henüz yayımlanmış bir yazı yok.</p>
          )}
        </IndexedPageSection>

        <IndexedPageSection id="arsiv">
          <IndexedPageIntro
            id="arsiv"
            title="Diğer yazılar"
            description="Satış konuşmaları, güvenlik sınırları, takip ve insana devretme üzerine kısa notlar."
          />
          <div className="mt-10 grid gap-x-8 gap-y-12 sm:grid-cols-2 xl:grid-cols-3">
            {rest.map((post) => (
              <div key={post.slug} className="grid min-w-0">
                <ArticleCard article={post} basePath="/blog" />
              </div>
            ))}
          </div>
        </IndexedPageSection>
      </IndexedPageLayout>
    </>
  );
}
