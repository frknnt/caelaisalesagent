import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { PageContainer } from "@/components/layout/PageContainer";
import { Block, BlockHeader, Eyebrow } from "@/components/spartan/Spartan";
import type { Article } from "@/types/content";

import { ArticleCard } from "./ArticleCard";

interface ArticleBodyProps {
  article: Article;
  related: Article[];
  basePath: "/blog" | "/resources";
  backLabel: string;
}

export function ArticleBody({
  article,
  related,
  basePath,
  backLabel,
}: ArticleBodyProps) {
  return (
    <>
      <article>
        <header className="mx-auto max-w-[86rem] px-6 pt-10 pb-12 sm:px-10 sm:pt-14 sm:pb-16 lg:px-16 xl:px-20">
          <Eyebrow className="animate-[rise_0.8s_var(--ease-out-soft)_both]">
            {article.category}
          </Eyebrow>
          <div className="mx-auto mt-10 max-w-3xl animate-[rise_0.9s_var(--ease-out-soft)_0.1s_both]">
            <Link
              href={basePath}
              className="inline-flex min-h-11 items-center gap-2 font-medium text-[#3c3f46] transition-colors hover:text-[#141517]"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              {backLabel}
            </Link>
            <p className="mt-6 font-mono text-xs tracking-[0.08em] text-[#7b7f87] uppercase">
              {article.readingTime}
            </p>
            <h1 className="mt-4 text-[clamp(2.25rem,1.5rem+3vw,4rem)] leading-[1.05] font-medium tracking-[-0.045em] text-balance text-[#141517]">
              {article.title}
            </h1>
            <p className="text-body mt-6 text-lg leading-relaxed sm:text-xl">
              {article.intro}
            </p>
          </div>
        </header>
        <PageContainer
          width="text"
          className="border-t border-[#d5d7db] pt-6 pb-14 sm:pb-20"
        >
          <div className="prose-cael">
            {article.sections.map((section) => (
              <section key={section.heading}>
                <h2>{section.heading}</h2>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                {section.list ? (
                  <ul>
                    {section.list.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))}
          </div>
        </PageContainer>
      </article>
      <Block labelledBy="related-heading" className="pb-10">
        <BlockHeader
          eyebrow="Devamı"
          id="related-heading"
          title="Okumaya devam edin"
        />
        <div className="mt-12 grid gap-x-8 gap-y-12 md:grid-cols-3">
          {related.map((item) => (
            <ArticleCard key={item.slug} article={item} basePath={basePath} />
          ))}
        </div>
      </Block>
    </>
  );
}
