"use client";

import { ArrowRight, Check, CircleDashed } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { routes } from "@/data/navigation";
import {
  cardLimitMetrics,
  formatKurus,
  limitValue,
  quantityLabel,
  type CatalogPlan,
  type PlanCatalogData,
} from "@/lib/billing/catalog";
import { cn } from "@/lib/cn";
import {
  assistantLines,
  lineDefinitions,
  type AssistantLine,
} from "@/lib/workspace/assistant-line";

type Level = 2 | 3;
type Billing = "monthly" | "annual";
const H = ({
  level,
  ...props
}: { level: Level } & React.ComponentProps<"h2">) =>
  level === 2 ? <h2 {...props} /> : <h3 {...props} />;

/** Where a visitor asks for a written offer or a demo. */
export const QUOTE_HREF = "/contact?topic=sales";

/**
 * Plans of an assistant line: line summary, the published plan cards (the
 * recommended one dark) and add-ons. Used by the panel (/app/plans, line
 * fixed) and the marketing page (/pricing, line chosen with tabs). Amounts
 * come only from the database catalog (`public_plan_catalog`, managed in the
 * Cael panel). There is no free plan and no written fallback: with nothing
 * published the visitor is asked to request an offer or a demo. Prices are
 * TRY, VAT excluded; a price of 0 reads as a quoted price.
 */

type ViewCard = {
  plan: CatalogPlan;
  /** Formatted amount, or "Özel teklif" for a quoted plan. */
  price: string;
  /** Suffix after the amount, e.g. "+ KDV / ay". */
  unit: string | null;
  priceNote: string;
  limits: { label: string; value: string }[];
};

function catalogCards(catalog: PlanCatalogData, billing: Billing): ViewCard[] {
  return catalog.plans.map((plan) => {
    const annual = billing === "annual" && plan.annualKurus !== null;
    const amount = annual ? plan.annualKurus! : plan.monthlyKurus;
    const quoted = amount === 0;
    return {
      plan,
      price: quoted ? "Özel teklif" : formatKurus(amount),
      unit: quoted ? null : `+ KDV / ${annual ? "yıl" : "ay"}`,
      priceNote: quoted
        ? "Kullanımınıza göre fiyatlandırılır"
        : billing === "annual" && !annual
          ? "Bu planda yalnız aylık ödeme var"
          : "Fiyatlara KDV dahil değildir",
      limits: cardLimitMetrics.map(([metric, label]) => ({
        label,
        value: limitValue(plan.limits[metric]),
      })),
    };
  });
}

/** No published plan: offers are written per customer. */
function QuoteOnly({
  level,
  unavailable,
}: {
  level: Level;
  unavailable: boolean;
}) {
  return (
    <section
      aria-labelledby="quote-title"
      className="border-line bg-paper mt-6 rounded-[1.5rem] border p-6 sm:p-8"
    >
      <H
        level={level}
        id="quote-title"
        className="font-display text-2xl font-semibold tracking-tight"
      >
        {unavailable
          ? "Planlar şu anda yüklenemedi"
          : "Planlar teklifle belirlenir"}
      </H>
      <p className="text-body mt-2 max-w-2xl">
        {unavailable
          ? "Biraz sonra tekrar deneyin veya teklif almak için bize ulaşın."
          : "Şu an yayında hazır bir plan yok. İhtiyacınıza göre size yazılı teklif hazırlayabiliriz."}
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Link
          href={QUOTE_HREF}
          className="focus-ring bg-ink inline-flex min-h-12 items-center gap-2 rounded-full px-5 text-sm font-semibold text-white hover:bg-black"
        >
          Teklif isteyin
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
        <Link
          href={routes.startFree}
          className="focus-ring border-line hover:border-edge inline-flex min-h-12 items-center rounded-full border px-5 text-sm font-semibold"
        >
          Demo planlayın
        </Link>
      </div>
    </section>
  );
}

export function PlanCatalog({
  initialLine,
  selectableLine = false,
  heading,
  level = 2,
  changeLineHref,
  catalog = null,
  unavailable = false,
  currentPlanId,
  planAction,
  addonsSection,
}: {
  initialLine: AssistantLine;
  /** Marketing page: visitors pick the line with tabs. */
  selectableLine?: boolean;
  heading?: ReactNode;
  /** Heading level of cards and sections below the page heading. */
  level?: Level;
  changeLineHref?: string;
  /** Published catalog from the database; null asks for an offer instead. */
  unavailable?: boolean;
  catalog?: PlanCatalogData | null;
  /** The signed-in customer's plan, marked on its card. */
  currentPlanId?: string;
  /** Replaces a card's call to action (the panel's plan request). */
  planAction?: (plan: CatalogPlan) => ReactNode;
  /** Replaces the read-only add-on list (the panel's purchase section). */
  addonsSection?: ReactNode;
}) {
  const [lineKey, setLineKey] = useState<AssistantLine>(initialLine);
  const [billing, setBilling] = useState<Billing>("monthly");
  const line = lineDefinitions[lineKey];
  const switchable = Boolean(
    catalog?.plans.some((plan) => plan.annualKurus !== null),
  );
  const period = switchable ? billing : "monthly";
  const cards = catalog ? catalogCards(catalog, period) : [];

  return (
    <div>
      {heading || switchable ? (
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>{heading}</div>
          {switchable ? (
            <div
              role="radiogroup"
              aria-label="Faturalama dönemi"
              className="border-line bg-paper inline-flex rounded-full border p-1"
            >
              {(["monthly", "annual"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={billing === value}
                  onClick={() => setBilling(value)}
                  className={cn(
                    "focus-ring min-h-10 rounded-full px-5 text-sm font-semibold transition-colors",
                    billing === value ? "bg-ink text-white" : "text-body",
                  )}
                >
                  {value === "monthly" ? "Aylık" : "Yıllık"}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {selectableLine ? (
        <div
          role="radiogroup"
          aria-label="Asistanınız ne için?"
          className="bg-mist mt-6 inline-flex flex-wrap gap-1 rounded-full p-1"
        >
          {assistantLines.map((key) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={lineKey === key}
              onClick={() => setLineKey(key)}
              className={cn(
                "focus-ring min-h-11 rounded-full px-5 text-sm font-semibold transition-colors",
                lineKey === key
                  ? "bg-ink text-white"
                  : "text-body hover:text-ink",
              )}
            >
              {lineDefinitions[key].label}
            </button>
          ))}
        </div>
      ) : null}

      <section
        aria-label={`${line.label} hattında temsilciniz`}
        className="bg-mist mt-6 rounded-[1.5rem] px-6 py-5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-semibold">{line.audience}</p>
          {changeLineHref ? (
            <Link
              href={changeLineHref}
              className="text-body text-sm font-medium underline-offset-4 hover:underline"
            >
              Hattı değiştir
            </Link>
          ) : null}
        </div>
        <ul className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
          {line.capabilities.map((capability) => (
            <li key={capability.label} className="text-body flex gap-2 text-sm">
              {capability.status === "available" ? (
                <Check
                  aria-hidden="true"
                  className="text-cael-ink mt-0.5 size-4 shrink-0"
                />
              ) : (
                <CircleDashed
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 opacity-60"
                />
              )}
              <span>
                {capability.label}
                {capability.status === "planned" ? (
                  <span className="bg-paper ml-1.5 inline-block rounded-full px-2 py-px text-[0.6875rem] font-semibold whitespace-nowrap">
                    Planlanan
                  </span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {cards.length ? (
        <ul className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {cards.map(({ plan, price, unit, priceNote, limits }) => {
            const dark = plan.recommended;
            const current = plan.id === currentPlanId;
            return (
              <li
                key={plan.id}
                aria-labelledby={`plan-${plan.id}`}
                className={cn(
                  "flex flex-col overflow-hidden rounded-[1.5rem] border",
                  dark
                    ? "relative border-[#2b2d33] bg-[linear-gradient(165deg,#3a3c42_0%,#1b1c20_38%,#0b0c0e_100%)] text-white shadow-[0_24px_60px_-28px_rgba(0,0,0,0.7)]"
                    : "border-line bg-paper",
                )}
              >
                {dark ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-24 -right-16 size-56 rounded-full bg-white/10 blur-3xl"
                    />
                    <p className="relative border-b border-white/10 px-6 py-2 text-xs font-semibold text-white/80">
                      Önerilen
                    </p>
                  </>
                ) : null}
                <div className="relative p-6">
                  <div className="flex items-start justify-between gap-3">
                    <H
                      level={level}
                      id={`plan-${plan.id}`}
                      className="font-display text-2xl font-semibold tracking-tight"
                    >
                      {plan.name}
                    </H>
                    {current ? (
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                          dark
                            ? "bg-white/15 text-white"
                            : "bg-mint-soft text-mint-ink",
                        )}
                      >
                        Mevcut planınız
                      </span>
                    ) : null}
                  </div>
                  <p
                    className={cn(
                      "mt-1 text-sm",
                      dark ? "text-white/65" : "text-body",
                    )}
                  >
                    {plan.audience}
                  </p>
                  <p className="mt-5 flex flex-wrap items-baseline gap-1.5">
                    <span className="font-display text-[2rem] leading-none font-semibold tabular-nums">
                      {price}
                    </span>
                    {unit ? (
                      <span
                        className={cn(
                          "text-sm",
                          dark ? "text-white/65" : "text-body",
                        )}
                      >
                        {unit}
                      </span>
                    ) : null}
                  </p>
                  <p
                    className={cn(
                      "mt-1 text-sm",
                      dark ? "text-white/65" : "text-body",
                    )}
                  >
                    {priceNote}
                  </p>
                  {current ? (
                    <p
                      className={cn(
                        "mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-full border px-5 text-sm font-semibold",
                        dark
                          ? "border-white/20 text-white"
                          : "border-line text-body",
                      )}
                    >
                      Şu an bu plandasınız
                    </p>
                  ) : planAction ? (
                    <div className="mt-5">{planAction(plan)}</div>
                  ) : (
                    <Link
                      href={routes.startFree}
                      className={cn(
                        "focus-ring mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition",
                        dark
                          ? "text-ink bg-white hover:bg-white/90"
                          : "border-line hover:border-edge border",
                      )}
                    >
                      Demo planla
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </Link>
                  )}
                </div>
                <dl
                  className={cn(
                    "relative divide-y border-t px-6",
                    dark
                      ? "divide-white/10 border-white/10"
                      : "divide-line border-line",
                  )}
                >
                  {limits.map((limit) => (
                    <div
                      key={limit.label}
                      className="flex items-baseline justify-between gap-4 py-2.5 text-sm"
                    >
                      <dt className={dark ? "text-white/65" : "text-body"}>
                        {limit.label}
                      </dt>
                      <dd className="text-right font-semibold whitespace-nowrap">
                        {limit.value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div
                  className={cn(
                    "relative flex-1 border-t p-6",
                    dark ? "border-white/10" : "border-line",
                  )}
                >
                  {plan.description ? (
                    <p className="text-sm font-semibold">{plan.description}</p>
                  ) : null}
                  <ul className="mt-3 space-y-2">
                    {plan.features.map((feature) => (
                      <li
                        key={feature}
                        className={cn(
                          "flex gap-2 text-sm",
                          dark ? "text-white/80" : "text-body",
                        )}
                      >
                        <Check
                          aria-hidden="true"
                          className={cn(
                            "mt-0.5 size-4 shrink-0",
                            dark ? "text-white" : "text-cael-ink",
                          )}
                        />
                        {feature}
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <QuoteOnly level={level} unavailable={unavailable} />
      )}

      {addonsSection ??
        (catalog?.addons.length ? (
          <section aria-labelledby="addons-title" className="mt-10">
            <H
              level={level}
              id="addons-title"
              className="text-[1.0625rem] font-semibold tracking-tight"
            >
              Ek paketler
            </H>
            <p className="text-body mt-1 text-sm">
              Plan limitini aşınca, planı değiştirmeden bir dönemlik ek alın.
              Fiyatlara KDV dahil değildir.
            </p>
            <ul className="border-line bg-paper divide-line mt-4 divide-y rounded-[1.5rem] border px-6">
              {catalog.addons.map((addon) => (
                <li
                  key={addon.key}
                  className="flex items-start justify-between gap-4 py-3"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      {addon.title}
                    </span>
                    <span className="text-body block text-sm">
                      {quantityLabel(addon.metric, addon.quantity)}
                      {addon.detail ? ` · ${addon.detail}` : ""}
                    </span>
                  </span>
                  <span className="bg-mist shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold">
                    {formatKurus(addon.priceKurus)} + KDV
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null)}
    </div>
  );
}
