import { ArrowLeft, ArrowRight, Clock, Lightbulb } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { allHelpGuideSlugs, findHelpGuide } from "@/data/help-center";
import { pageMetadata } from "@/lib/site/metadata";

export function generateStaticParams() {
  return allHelpGuideSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const match = findHelpGuide(slug);
  if (!match) return { title: "Rehber bulunamadı" };
  return pageMetadata({
    title: `${match.guide.title} · Yardım Merkezi`,
    description: match.guide.summary,
    path: `/support/${match.guide.slug}`,
  });
}

export default async function HelpGuidePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const match = findHelpGuide(slug);
  if (!match) notFound();

  const { category, guide } = match;
  const siblingGuides = category.guides.filter(
    (item) => item.slug !== guide.slug,
  );

  return (
    <div className="pt-28 pb-20 sm:pt-32">
      <PageContainer width="wide">
        <nav
          aria-label="Gezinme yolu"
          className="text-body flex flex-wrap items-center gap-2 text-sm"
        >
          <Link
            href="/support"
            className="hover:text-ink inline-flex items-center gap-1.5 font-medium"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Yardım Merkezi
          </Link>
          <span aria-hidden="true">/</span>
          <span>{category.title}</span>
        </nav>

        <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <article className="border-line bg-paper rounded-[1.5rem] border p-6 sm:p-10">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="bg-mist text-body rounded-full px-3 py-0.5 text-xs font-semibold">
                {category.title}
              </span>
              <span className="text-body inline-flex items-center gap-1 text-xs">
                <Clock aria-hidden="true" className="size-3.5" />
                {guide.readTime}
              </span>
            </div>

            <h1 className="font-display mt-4 text-[1.875rem] leading-tight font-semibold tracking-tight sm:text-[2.375rem]">
              {guide.title}
            </h1>
            <p className="text-body mt-4 text-base leading-relaxed sm:text-lg">
              {guide.intro}
            </p>

            <div className="divide-line mt-8 divide-y border-t border-line">
              {guide.sections.map((section) => (
                <section key={section.heading} className="py-7">
                  <h2 className="font-display text-xl font-semibold tracking-tight">
                    {section.heading}
                  </h2>
                  <p className="text-body mt-2.5 leading-relaxed">
                    {section.body}
                  </p>
                  {section.steps && section.steps.length > 0 ? (
                    <ol className="mt-4 space-y-2.5">
                      {section.steps.map((step, index) => (
                        <li
                          key={step}
                          className="bg-mist/60 flex items-start gap-3 rounded-2xl px-4 py-3 text-sm leading-relaxed"
                        >
                          <span className="bg-night grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold text-white tabular-nums">
                            {index + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  ) : null}
                </section>
              ))}
            </div>

            {guide.tip ? (
              <aside className="bg-cael-soft mt-4 flex items-start gap-3 rounded-[1.25rem] p-5">
                <Lightbulb
                  aria-hidden="true"
                  className="text-cael-ink mt-0.5 size-5 shrink-0"
                />
                <p className="text-sm leading-relaxed">
                  <strong className="font-semibold">İpucu: </strong>
                  {guide.tip}
                </p>
              </aside>
            ) : null}
          </article>

          <aside className="space-y-4 lg:sticky lg:top-24">
            {siblingGuides.length > 0 ? (
              <section
                aria-labelledby="related-guides-title"
                className="border-line bg-paper rounded-[1.5rem] border p-5"
              >
                <h2
                  id="related-guides-title"
                  className="text-sm font-semibold tracking-tight"
                >
                  Bu kategorideki diğer rehberler
                </h2>
                <ul className="divide-line mt-3 divide-y">
                  {siblingGuides.map((item) => (
                    <li key={item.slug}>
                      <Link
                        href={`/support/${item.slug}`}
                        className="group focus-ring -mx-2 flex items-center justify-between gap-2 rounded-xl px-2 py-2.5 text-sm font-medium transition-colors hover:bg-mist"
                      >
                        <span className="min-w-0 truncate">{item.title}</span>
                        <ArrowRight
                          aria-hidden="true"
                          className="text-body size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section className="bg-night rounded-[1.5rem] p-5 text-white">
              <h2 className="text-sm font-semibold">Hâlâ sorunuz mu var?</h2>
              <p className="mt-1.5 text-sm text-white/70">
                Ekibimiz kurulum, entegrasyon veya hesap konularında yardımcı
                olmaya hazır.
              </p>
              <Link
                href="/contact?topic=support"
                className="focus-ring text-ink mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold transition hover:bg-white/90"
              >
                Destekle iletişime geçin
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </section>
          </aside>
        </div>
      </PageContainer>
    </div>
  );
}
