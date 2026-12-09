import { CircleDashed } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { PageContainer } from "@/components/layout/PageContainer";

export const card = "border-line bg-paper rounded-[1.5rem] border p-6 sm:p-7";

/** The heading every assistant page shares. */
export function AssistantPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <header className="mb-6 max-w-2xl">
        <h1 className="font-display text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
          {title}
        </h1>
        <p className="text-body mt-2">{intro}</p>
      </header>
      <div className="space-y-5">{children}</div>
    </PageContainer>
  );
}

/**
 * A feature with no working backend yet. It says so plainly and names the
 * next step, and never offers a control that would look like it works.
 */
export function NotConnected({
  title,
  body,
  nextStep,
  items,
  link,
}: {
  title: string;
  body: string;
  nextStep: string;
  items?: string[];
  link?: { href: string; label: string };
}) {
  return (
    <section className={card} aria-labelledby={`nc-${slug(title)}`}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 id={`nc-${slug(title)}`} className="text-xl font-medium">
          {title}
        </h2>
        <span className="bg-mist text-ink inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
          <CircleDashed aria-hidden="true" className="size-3.5" />
          Henüz bağlı değil
        </span>
      </div>
      <p className="text-body mt-3 max-w-2xl">{body}</p>
      {items?.length ? (
        <ul className="text-body mt-4 list-disc space-y-1 pl-5 text-sm">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}
      <p className="mt-4 text-sm">
        <span className="font-semibold">Sonraki adım: </span>
        {nextStep}
      </p>
      {link ? (
        <Link
          href={link.href}
          className="focus-ring border-line hover:border-edge mt-4 inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-medium"
        >
          {link.label}
        </Link>
      ) : null}
    </section>
  );
}

function slug(value: string) {
  return value
    .toLocaleLowerCase("tr")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
