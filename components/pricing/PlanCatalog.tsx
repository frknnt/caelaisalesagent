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
  type PlanCatalogData,
} from "@/lib/billing/catalog";
import { cn } from "@/lib/cn";
import {
  assistantLines,
  lineDefinitions,
  type AssistantLine,
} from "@/lib/workspace/assistant-line";
import {
  addOnGroups,
  formatMoney,
  hasPeriodChoice,
  planCards,
  planOffers,
  type Billing,
} from "@/lib/workspace/plan-catalog";

type Level = 2 | 3;
const H = ({
  level,
  ...props
}: { level: Level } & React.ComponentProps<"h2">) =>
  level === 2 ? <h2 {...props} /> : <h3 {...props} />;

/**
 * Plans of an assistant line: line summary, Build/Team/Scale cards (the
 * recommended one dark) and add-ons. Used by the panel (/app/plans, line
 * fixed) and the marketing page (/pricing, line chosen with tabs). Amounts
 * come only from the database catalog (`public_plan_catalog`, managed in the
 * Cael panel); without a published catalog each plan shows its own wording
 * from data/pricing.ts. Prices are TRY, VAT excluded.
 */

type ViewCard = {
  id: string;
  name: string;
  audience: string;
  description: string;
  features: string[];
  trialDays: number | null;
  recommended: boolean;
  /** Formatted amount, or the plan's own wording when there is none. */
  price: string;
  /** Suffix after the amount, e.g. "+ KDV / ay". */
  unit: string | null;
  priceNote: string;
  limits: { label: string; value: string }[];
  cta: { label: string; href: string };
  free: boolean;
};

function catalogCards(
  catalog: PlanCatalogData,
  billing: Billing,
  freeCta?: { label: string; href: string },
): ViewCard[] {
  return catalog.plans.map((plan) => {
    const free = plan.monthlyKurus === 0;
    const annual = billing === "annual" && plan.annualKurus !== null;
    const amount = annual ? plan.annualKurus! : plan.monthlyKurus;
    return {
      id: plan.id,
      name: plan.name,
      audience: plan.audience,
      description: plan.description,
      features: plan.features,
      trialDays: plan.trialDays,
      recommended: plan.recommended,
      price: free ? "Ücretsiz" : formatKurus(amount),
      unit: free ? null : `+ KDV / ${annual ? "yıl" : "ay"}`,
      priceNote: free
        ? "Kredi kartı gerekmez"
        : billing === "annual" && !annual
          ? "Bu planda yalnız aylık ödeme var"
          : "Fiyatlara KDV dahil değildir",
      limits: cardLimitMetrics.map(([metric, label]) => ({
        label,
        value: limitValue(plan.limits[metric]),
      })),
      cta: free
        ? (freeCta ?? { label: "Ücretsiz Başla", href: routes.startFree })
        : { label: "Satış ekibiyle görüşün", href: "/contact?topic=sales" },
      free,
    };
  });
}

function legacyCards(
  line: AssistantLine,
  billing: Billing,
  freeCta?: { label: string; href: string },
): ViewCard[] {
  return planCards(line, billing).map(
    ({ plan, offer, price, priced, limits }) => ({
      id: plan.id,
      name: plan.name,
      audience: plan.audience,
      description: plan.description,
      features: plan.features,
      trialDays: offer.trialDays,
      recommended: Boolean(offer.recommended),
      price,
      unit: priced ? `/ ${billing === "annual" ? "yıl" : "ay"}` : null,
      priceNote: plan.priceNote,
      limits,
      cta: plan.id === "build" && freeCta ? freeCta : plan.cta,
      free: plan.id === "build",
    }),
  );
}
export function PlanCatalog({
  initialLine,
  selectableLine = false,
  heading,
  level = 2,
  freeCta,
  changeLineHref,
  catalog = null,
  currentPlanId,
  addonsSection,
}: {
  initialLine: AssistantLine;
  /** Marketing page: visitors pick the line with tabs. */
  selectableLine?: boolean;
  heading?: ReactNode;
  /** Heading level of cards and sections below the page heading. */
  level?: Level;
  /** Overrides the free plan's call to action (the panel continues to /app). */
  freeCta?: { label: string; href: string };
  changeLineHref?: string;
  /** Published catalog from the database; null shows the written wording. */
  catalog?: PlanCatalogData | null;
  /** The signed-in customer's plan, marked on its card. */
  currentPlanId?: string;
  /** Replaces the read-only add-on list (the panel's purchase section). */
  addonsSection?: ReactNode;
}) {
  const [lineKey, setLineKey] = useState<AssistantLine>(initialLine);
  const [billing, setBilling] = useState<Billing>("monthly");
  const line = lineDefinitions[lineKey];
  const switchable = catalog
    ? catalog.plans.some(
        (plan) => plan.annualKurus !== null && plan.monthlyKurus > 0,
      )
    : hasPeriodChoice(planOffers[lineKey]);
  const period = switchable ? billing : "monthly";
  const cards = catalog
    ? catalogCards(catalog, period, freeCta)
    : legacyCards(lineKey, period, freeCta);
  const sub = (level + 1) as 3 | 4;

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

      <ul className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {cards.map((plan) => {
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
                  ) : plan.trialDays ? (
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                        dark
                          ? "bg-white/15 text-white"
                          : "bg-cael-soft text-cael-ink",
                      )}
                    >
                      {plan.trialDays} gün ücretsiz deneme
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
                <p className="mt-5 flex items-baseline gap-1.5">
                  <span className="font-display text-[2rem] leading-none font-semibold tabular-nums">
                    {plan.price}
                  </span>
                  {plan.unit ? (
                    <span
                      className={cn(
                        "text-sm",
                        dark ? "text-white/65" : "text-body",
                      )}
                    >
                      {plan.unit}
                    </span>
                  ) : null}
                </p>
                <p
                  className={cn(
                    "mt-1 text-sm",
                    dark ? "text-white/65" : "text-body",
                  )}
                >
                  {plan.priceNote}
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
                ) : (
                  <Link
                    href={plan.cta.href}
                    className={cn(
                      "focus-ring mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition",
                      dark
                        ? "text-ink bg-white hover:bg-white/90"
                        : plan.free
                          ? "bg-ink text-white hover:bg-black"
                          : "border-line hover:border-edge border",
                    )}
                  >
                    {plan.cta.label}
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
                {plan.limits.map((limit) => (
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

      {addonsSection ?? (
        <section aria-labelledby="addons-title" className="mt-10">
          <H
            level={level}
            id="addons-title"
            className="text-[1.0625rem] font-semibold tracking-tight"
          >
            Ek paketler
          </H>
          {catalog ? (
            <>
              <p className="text-body mt-1 text-sm">
                Plan limitini aşınca, planı değiştirmeden bir dönemlik ek alın.
                Fiyatlara KDV dahil değildir.
              </p>
              {catalog.addons.length ? (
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
              ) : (
                <p className="text-body mt-4 text-sm">
                  Şu an satışta ek paket yok.
                </p>
              )}
            </>
          ) : (
            <>
              <p className="text-body mt-1 text-sm">
                Ek paketler ücretli planlara eklenecek. Fiyatı açıklanmayan
                paketler “Yakında” olarak görünür ve satın alınamaz.
              </p>
              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                {addOnGroups.map((group) => (
                  <section
                    key={group.title}
                    aria-label={group.title}
                    className="border-line bg-paper rounded-[1.5rem] border p-6"
                  >
                    {sub === 3 ? (
                      <h3 className="font-semibold">{group.title}</h3>
                    ) : (
                      <h4 className="font-semibold">{group.title}</h4>
                    )}
                    <p className="text-body text-sm">{group.detail}</p>
                    <ul className="divide-line mt-3 divide-y">
                      {group.items.map((item) => (
                        <li
                          key={item.key}
                          className="flex items-start justify-between gap-4 py-3"
                        >
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold">
                              {item.title}
                            </span>
                            <span className="text-body block text-sm">
                              {item.detail}
                            </span>
                          </span>
                          <span className="bg-mist text-body shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold">
                            {item.monthly
                              ? `${formatMoney(item.monthly)} / ay`
                              : "Yakında"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
