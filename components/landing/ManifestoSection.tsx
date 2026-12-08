"use client";

import {
  ChevronsRight,
  Database,
  Lock,
  ShieldCheck,
  UserRoundCheck,
} from "lucide-react";
import Link from "next/link";
import { useRef } from "react";

import { manifesto, systemCopy } from "@/data/home-tr";
import { routes } from "@/data/navigation";
import { gsap, MOTION_OK, useGSAP } from "@/lib/gsap";

const pointIcons = [Lock, UserRoundCheck, Database, ShieldCheck];

export function ManifestoSection() {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        gsap.fromTo(
          "[data-word]",
          { color: "#c3c5ca" },
          {
            color: "#141517",
            stagger: 0.12,
            ease: "none",
            scrollTrigger: {
              trigger: "[data-manifesto]",
              start: "top 78%",
              end: "bottom 50%",
              scrub: 0.4,
            },
          },
        );
        gsap.from("[data-point]", {
          opacity: 0,
          y: 24,
          duration: 0.8,
          stagger: 0.1,
          ease: "power3.out",
          clearProps: "opacity,transform",
          scrollTrigger: {
            trigger: "[data-points]",
            start: "top 85%",
            once: true,
          },
        });
      });
    },
    { scope: ref },
  );

  return (
    <section
      ref={ref}
      aria-labelledby="manifesto-title"
      className="mt-2 px-2 sm:mt-3 sm:px-3"
    >
      <div className="mx-auto grid max-w-[86rem] gap-14 px-6 py-16 sm:px-10 sm:py-24 lg:grid-cols-[1.15fr_1fr] lg:gap-20 lg:px-12">
        <div className="flex flex-col items-start lg:justify-between">
          <h2
            id="manifesto-title"
            data-manifesto
            className="text-[clamp(1.75rem,1.2rem+1.9vw,3rem)] max-w-[13.5em] leading-[1.1] font-medium tracking-[-0.015em]"
          >
            {manifesto.split(" ").map((word, index) => (
              <span key={index} data-word>
                {word}{" "}
              </span>
            ))}
          </h2>
          <Link
            href={routes.startFree}
            className="group bg-ink text-paper mt-12 inline-flex min-h-16 items-center gap-5 rounded-2xl py-2 pr-8 pl-2 text-lg font-medium transition-[translate] duration-300 hover:-translate-y-0.5"
          >
            <span className="text-ink inline-flex size-12 items-center justify-center rounded-xl bg-white transition-transform duration-500 group-hover:rotate-180">
              <ChevronsRight className="size-5" aria-hidden="true" />
            </span>
            Ücretsiz başla
          </Link>
        </div>

        <div className="lg:pt-3">
          <div className="flex items-center gap-4">
            <p className="font-mono text-xs tracking-[0.08em] whitespace-nowrap text-[#3c3f46] uppercase">
              {systemCopy.status}
            </p>
            <span aria-hidden="true" className="h-px flex-1 bg-[#cfd1d6]" />
            <span
              aria-hidden="true"
              className="relative inline-flex h-5 w-9 items-center rounded-full border-2 border-[#141517] px-0.5"
            >
              <span className="ml-auto size-2.5 animate-[pulse-dot_1.8s_ease-in-out_infinite] rounded-full bg-[#22b26b]" />
            </span>
          </div>
          <p className="text-body mt-8 max-w-xl text-[1.0625rem] leading-relaxed">
            {systemCopy.description}
          </p>
          <ul
            data-points
            className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2"
          >
            {systemCopy.points.map((point, index) => {
              const Icon = pointIcons[index] ?? ShieldCheck;
              return (
                <li key={point} data-point>
                  <span className="bg-ink inline-flex size-12 items-center justify-center rounded-xl text-white shadow-[0_8px_18px_-8px_rgb(0_0_0/0.5)]">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <p className="text-body mt-5 max-w-[17rem] text-[0.9375rem] leading-relaxed">
                    {point}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
