"use client";

import { Check } from "lucide-react";
import { useState } from "react";

import { ChevronLink, TextLink } from "@/components/spartan/Spartan";
import { pricingPlans, teamShapes } from "@/data/pricing";
import { cn } from "@/lib/cn";

/** Pick the shape of your team to highlight the plan that fits. */
export function PlanExplorer() {
  const [selected, setSelected] = useState<string>("team");

  return (
    <div>
      <fieldset>
        <legend className="font-mono text-xs tracking-[0.08em] text-[#3c3f46] uppercase">
          Cael’i kim kullanacak?
        </legend>
        <div className="mt-4 flex flex-wrap gap-x-8 gap-y-1">
          {teamShapes.map((shape) => (
            <label
              key={shape.id}
              className="has-focus-visible:outline-violet flex min-h-12 cursor-pointer items-center border-b-2 border-transparent text-lg font-medium text-[#9a9ea6] transition-colors duration-200 hover:text-[#141517] has-checked:border-[#141517] has-checked:text-[#141517] has-focus-visible:outline-3 has-focus-visible:outline-offset-4"
            >
              <input
                type="radio"
                name="team-shape"
                value={shape.id}
                checked={selected === shape.id}
                onChange={() => setSelected(shape.id)}
                className="sr-only"
              />
              {shape.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-10 grid gap-x-6 gap-y-10 lg:grid-cols-3">
        {pricingPlans.map((plan) => {
          const active = plan.id === selected;
          return (
            <section
              key={plan.id}
              aria-labelledby={`plan-${plan.id}`}
              className={cn(
                "relative isolate flex flex-col overflow-hidden transition-colors duration-300",
                active
                  ? "rounded-[1.75rem] bg-[#141517] p-7 text-white sm:p-9"
                  : "border-t border-[#d5d7db] pt-7 text-[#141517] lg:pt-9",
              )}
            >
              {active ? (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 -z-10 bg-[radial-gradient(40rem_26rem_at_80%_110%,#34363b_0%,#1b1c1f_55%,#141517_100%)]"
                />
              ) : null}
              <div className="flex min-h-8 items-center justify-between gap-3">
                <h2
                  id={`plan-${plan.id}`}
                  className="text-2xl leading-none font-medium tracking-[-0.03em]"
                >
                  {plan.name}
                </h2>
                {active ? (
                  <span className="font-mono text-xs tracking-[0.08em] text-white/70 uppercase">
                    Size uygun
                  </span>
                ) : null}
              </div>
              <p className={cn("mt-2", active ? "text-white/65" : "text-body")}>
                {plan.audience}
              </p>
              <p className="mt-10 text-[2.5rem] leading-tight font-medium tracking-[-0.04em]">
                {plan.price}
              </p>
              <p
                className={cn(
                  "mt-1 text-[0.9375rem]",
                  active ? "text-white/65" : "text-body",
                )}
              >
                {plan.priceNote}
              </p>
              <p className="mt-6">{plan.description}</p>
              <ul className="mt-6 space-y-3">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex gap-3 leading-snug">
                    <Check
                      className={cn(
                        "mt-0.5 size-5 shrink-0",
                        active ? "text-white" : "text-[#141517]",
                      )}
                      aria-hidden="true"
                    />
                    {feature}
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-10">
                {active ? (
                  <ChevronLink href={plan.cta.href} tone="light">
                    {plan.cta.label}
                  </ChevronLink>
                ) : (
                  <TextLink href={plan.cta.href}>{plan.cta.label}</TextLink>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
