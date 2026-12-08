import { ArrowUpRight, Check, CircleDashed } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/cn";
import { templatePacks } from "@/lib/onboarding/template-packs";
import type {
  Integration,
  LineDefinition,
} from "@/lib/workspace/assistant-line";

const surface = "rounded-[1.5rem] border border-line bg-paper";

/** Suggested next steps for the chosen line; links only to pages that exist. */
export function SuggestedSteps({ line }: { line: LineDefinition }) {
  return (
    <section aria-labelledby="line-steps-title" className={cn(surface, "p-6")}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="line-steps-title"
          className="text-[1.0625rem] font-semibold tracking-tight"
        >
          {line.label} için önerilen adımlar
        </h2>
        <Link
          href="/app/business"
          className="text-body text-sm font-medium underline-offset-4 hover:underline"
        >
          İşletme türünü değiştir
        </Link>
      </div>
      <ol className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {line.steps.map((step, index) => (
          <li
            key={step.title}
            className="bg-mist flex flex-col rounded-2xl p-4"
          >
            <span className="text-body text-xs font-semibold tabular-nums">
              {index + 1}. adım
            </span>
            <span className="mt-1 font-semibold">{step.title}</span>
            <span className="text-body mt-1 flex-1 text-sm">{step.detail}</span>
            <Link
              href={step.href}
              className="mt-3 inline-flex min-h-10 items-center gap-1.5 self-start text-sm font-semibold underline-offset-4 hover:underline"
            >
              {step.action}
              <ArrowUpRight aria-hidden="true" className="size-4" />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

function IntegrationRow({ item }: { item: Integration }) {
  const available = item.status === "available";
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span
        aria-hidden="true"
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-full",
          available ? "bg-cael-soft text-cael-ink" : "bg-mist text-body",
        )}
      >
        {available ? (
          <Check className="size-4" />
        ) : (
          <CircleDashed className="size-4" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">
          {item.name}
        </span>
        <span className="text-body block text-xs">{item.group}</span>
      </span>
      <span
        className={cn(
          "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold",
          available ? "bg-cael-soft text-cael-ink" : "bg-mist text-body",
        )}
      >
        {available
          ? item.plan
            ? `Destekleniyor · ${item.plan}`
            : "Destekleniyor"
          : "Planlanan"}
      </span>
    </li>
  );
}

/**
 * Integration catalog for a line. "Destekleniyor" means the product has the
 * connector type today; it never claims this workspace has connected it.
 */
export function IntegrationCatalog({
  line,
  limit,
}: {
  line: LineDefinition;
  limit?: number;
}) {
  const items = limit ? line.integrations.slice(0, limit) : line.integrations;
  const hidden = line.integrations.length - items.length;
  return (
    <section
      id="entegrasyonlar"
      aria-labelledby="line-integrations-title"
      className={cn(surface, "scroll-mt-24 p-6")}
    >
      <h2
        id="line-integrations-title"
        className="text-[1.0625rem] font-semibold tracking-tight"
      >
        Entegrasyonlar
      </h2>
      <p className="text-body mt-1 text-sm">
        Planlananlar henüz bağlanamaz; hazır olduğunda burada açılır.
      </p>
      <ul className="divide-line mt-3 divide-y">
        {items.map((item) => (
          <IntegrationRow key={item.name} item={item} />
        ))}
      </ul>
      {hidden > 0 ? (
        <Link
          href="/app/business#entegrasyonlar"
          className="mt-2 inline-flex min-h-10 items-center text-sm font-semibold underline-offset-4 hover:underline"
        >
          Tümünü gör ({hidden} daha)
        </Link>
      ) : null}
    </section>
  );
}

/** Ready template packs for the line, or an honest "planned" note. */
export function TemplatePackList({ line }: { line: LineDefinition }) {
  return (
    <section aria-labelledby="line-packs-title" className={cn(surface, "p-6")}>
      <h2
        id="line-packs-title"
        className="text-[1.0625rem] font-semibold tracking-tight"
      >
        Şablon paketleri
      </h2>
      {line.templatePacks.length ? (
        <>
          <p className="text-body mt-1 text-sm">
            Kurulumda bunlardan biriyle hızlı başlayabilirsiniz.
          </p>
          <ul className="mt-3 space-y-2">
            {line.templatePacks.map((key) => (
              <li key={key} className="bg-mist rounded-2xl px-4 py-3">
                <span className="block text-sm font-semibold">
                  {templatePacks[key].label}
                </span>
                <span className="text-body block text-sm">
                  {templatePacks[key].summary}
                </span>
              </li>
            ))}
          </ul>
          <Link
            href="/app/onboarding"
            className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold underline-offset-4 hover:underline"
          >
            Kurulumda paket seç
          </Link>
        </>
      ) : (
        <p className="text-body mt-2 text-sm">
          {line.label} için hazır şablon paketi planlanıyor. Şimdilik kurulumu
          genel adımlarla tamamlayabilirsiniz; temsilci onayladığınız bilgi
          kaynaklarıyla çalışır.
        </p>
      )}
    </section>
  );
}
