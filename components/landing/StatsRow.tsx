"use client";

import { useRef } from "react";

import { homeStats } from "@/data/home-tr";
import { gsap, MOTION_OK, useGSAP } from "@/lib/gsap";

/** Final values are in the HTML; counters only replay them on scroll. */
export function StatsRow() {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const items = gsap.utils.toArray<HTMLElement>("[data-stat]");
        items.forEach((item, index) => {
          const output = item.querySelector<HTMLElement>("[data-count]");
          if (!output) return;
          const to = Number(item.dataset.to);
          const counter = { value: Number(item.dataset.from) };
          output.textContent = String(counter.value);
          gsap.to(counter, {
            value: to,
            duration: 1.8,
            delay: index * 0.12,
            ease: "power3.out",
            onUpdate: () => {
              output.textContent = String(Math.round(counter.value));
            },
            scrollTrigger: {
              trigger: ref.current,
              start: "top 88%",
              once: true,
            },
          });
          gsap.from(item, {
            opacity: 0,
            y: 24,
            duration: 0.8,
            delay: index * 0.12,
            ease: "power3.out",
            clearProps: "opacity,transform",
            scrollTrigger: {
              trigger: ref.current,
              start: "top 88%",
              once: true,
            },
          });
        });
      });
    },
    { scope: ref },
  );

  return (
    <section
      ref={ref}
      aria-label="Cael'in değişmez kuralları"
      className="mx-auto max-w-[86rem] px-6 pt-16 pb-6 sm:px-10 sm:pt-20 lg:px-16 xl:px-20"
    >
      <ul className="grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
        {homeStats.map((stat) => (
          <li
            key={stat.id}
            data-stat
            data-from={stat.from}
            data-to={stat.value}
          >
            <p className="font-mono text-[clamp(2.5rem,1.9rem+1.6vw,3.25rem)] leading-none font-normal tracking-[-0.04em] text-[#141517] tabular-nums">
              {stat.prefix}
              <span data-count>{stat.value}</span>
              {stat.suffix}
            </p>
            <p className="text-body mt-5 max-w-[17rem] text-[0.9375rem] leading-relaxed">
              {stat.text}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
