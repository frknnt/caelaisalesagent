import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import type { Article } from "@/types/content";

interface ArticleCardProps {
  article: Article;
  basePath: "/blog" | "/resources";
  headingLevel?: 2 | 3;
}

export function ArticleCard({
  article,
  basePath,
  headingLevel = 3,
}: ArticleCardProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <article className="group relative flex h-full flex-col border-t border-[#d5d7db] pt-6 pb-2 transition-colors duration-300 hover:border-[#141517]">
      <div className="flex items-center justify-between gap-3 font-mono text-xs tracking-[0.08em] text-[#7b7f87] uppercase">
        <span className="text-[#3c3f46]">{article.category}</span>
        <span>{article.readingTime}</span>
      </div>
      <Heading className="mt-8 text-2xl leading-tight font-medium tracking-[-0.03em]">
        <Link
          href={`${basePath}/${article.slug}`}
          className="rounded-lg after:absolute after:inset-0"
        >
          {article.title}
        </Link>
      </Heading>
      <p className="text-body mt-3 leading-relaxed">{article.description}</p>
      <span
        aria-hidden="true"
        className="mt-auto inline-flex items-center gap-2 pt-8 font-medium"
      >
        Okuyun
        <ArrowUpRight className="size-5 transition-[translate] duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </span>
    </article>
  );
}
