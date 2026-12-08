import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { PageContainer } from "@/components/layout/PageContainer";
import { Block, BlockHeader } from "@/components/spartan/Spartan";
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
        <header className="mx-auto max-w-[70rem] px-5 pt-10 pb-12 sm:px-8 sm:pt-14 sm:pb-16">
          <div className="mx-auto mt-10 max-w-3xl animate-[rise_0.9s_var(--ease-out-soft)_0.1s_both]">
            <Link
              href={basePath}
              className="inline-flex min-h-11 items-center gap-2 font-medium text-[#3c3f46] transition-colors hover:text-[#141517]"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              {backLabel}
            </Link>
            <p className="mt-6 text-[0.8125rem] text-[#8a8e95]">
              {article.readingTime}
            </p>
            <h1 className="mt-3 text-[clamp(2rem,1.3rem+2.4vw,3.25rem)] leading-[1.1] font-medium tracking-[-0.035em] text-balance text-[#14161a]">
              {article.title}
            </h1>
            <p className="mt-5 text-[1.0625rem] leading-relaxed text-[#5d6168]">
              {article.intro}
            </p>
          </div>
        </header>
        <PageContainer
          width="text"
          className="border-t border-[#ececee] pt-6 pb-14 sm:pb-20"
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
        <BlockHeader id="related-heading" title="Okumaya devam edin" />
        <div className="mt-12 grid gap-x-8 gap-y-12 md:grid-cols-3">
          {related.map((item) => (
            <ArticleCard key={item.slug} article={item} basePath={basePath} />
          ))}
        </div>
      </Block>
    </>
  );
}
