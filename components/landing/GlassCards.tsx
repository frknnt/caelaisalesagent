import {
  BookOpenCheck,
  Check,
  FileText,
  Mic,
  Moon,
  MousePointer2,
  Search,
  Send,
  SlidersHorizontal,
} from "lucide-react";
import type { ReactNode } from "react";

import { Reveal } from "@/components/motion/Reveal";
import { glassCards, glassMinorCards } from "@/data/home-tr";

/** Grayscale dune backdrop drawn in SVG, so no photo is needed. */
export function Dunes({ variant }: { variant: 0 | 1 }) {
  const paths =
    variant === 0
      ? [
          "M0 120 C 180 40, 360 210, 620 110 S 900 40, 1000 90 V0 H0Z",
          "M0 230 C 220 150, 420 300, 700 210 S 940 170, 1000 220 V0 H0Z",
          "M0 360 C 260 260, 520 420, 760 320 S 950 300, 1000 340 V0 H0Z",
        ]
      : [
          "M0 90 C 240 160, 420 20, 660 100 S 920 150, 1000 70 V0 H0Z",
          "M0 210 C 200 290, 480 140, 720 230 S 930 250, 1000 200 V0 H0Z",
          "M0 330 C 300 420, 560 260, 800 350 S 960 360, 1000 330 V0 H0Z",
        ];
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1000 700"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 -z-10 size-full"
    >
      <defs>
        <linearGradient id={`sky-${variant}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b9babd" />
          <stop offset="0.45" stopColor="#5d5e62" />
          <stop offset="0.75" stopColor="#232427" />
          <stop offset="1" stopColor="#1b1c1e" />
        </linearGradient>
        <linearGradient id={`ridge-${variant}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <filter id={`grain-${variant}`}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.85"
            numOctaves="2"
          />
          <feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0.09 0" />
        </filter>
      </defs>
      <rect width="1000" height="700" fill={`url(#sky-${variant})`} />
      {paths.map((d, index) => (
        <path
          key={index}
          d={d}
          fill={`url(#ridge-${variant})`}
          opacity={0.5 - index * 0.12}
          style={{ mixBlendMode: "soft-light" }}
        />
      ))}
      <rect width="1000" height="700" filter={`url(#grain-${variant})`} />
    </svg>
  );
}

function GlassWindow({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-[36rem]">
      <div className="absolute inset-x-[5%] -bottom-6 h-12 rounded-b-[1.5rem] border border-white/15 bg-white/10 backdrop-blur-md" />
      <div className="relative overflow-hidden rounded-[1.5rem] border border-white/35 bg-white/[0.16] shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_30px_60px_-30px_rgb(0_0_0/0.6)] backdrop-blur-xl">
        <div className="flex items-center justify-between border-b border-white/20 px-5 py-3.5">
          <div className="flex gap-1.5">
            <span className="size-2.5 rounded-full bg-white/85" />
            <span className="size-2.5 rounded-full bg-white/85" />
            <span className="size-2.5 rounded-full bg-white/85" />
          </div>
          <Search className="size-4 text-white/85" />
        </div>
        <div className="p-5 sm:p-7">{children}</div>
      </div>
    </div>
  );
}

function QualifyMock() {
  const checks = ["Niyet: yüksek", "Bütçe: paylaşıldı", "Aciliyet: bu çeyrek"];
  return (
    <GlassWindow>
      <div className="grid grid-cols-[1.25fr_1fr] gap-4">
        <div className="rounded-xl border border-white/25 bg-white/10 p-4 sm:p-5">
          <p className="text-[0.9375rem] font-medium text-white">
            Konuşma analiz ediliyor
          </p>
          <ul className="mt-4 space-y-3">
            {checks.map((label, index) => (
              <li key={label} className="flex items-center gap-2.5">
                <span
                  className="inline-flex size-4 animate-[check-in_6s_ease-out_infinite] items-center justify-center text-white"
                  style={{ animationDelay: `${index * 0.6}s` }}
                >
                  <Check className="size-3.5" strokeWidth={3} />
                </span>
                <span className="truncate text-xs text-white/85">{label}</span>
              </li>
            ))}
          </ul>
          <div className="mt-5 h-8 overflow-hidden rounded-lg bg-white/25">
            <div className="h-full origin-left animate-[bar-grow_6s_var(--ease-out-soft)_infinite] rounded-lg bg-white" />
          </div>
        </div>
        <div className="relative flex flex-col gap-3">
          <div className="flex flex-1 items-center justify-between gap-2 rounded-xl border border-white/25 bg-white/10 p-3">
            <div className="space-y-1.5">
              <span className="block h-1.5 w-10 rounded-full bg-white" />
              <span className="block h-1.5 w-14 rounded-full bg-white/50" />
              <span className="block h-1.5 w-12 rounded-full bg-white/50" />
            </div>
            <span className="font-mono text-xl text-white">86</span>
          </div>
          <div className="flex flex-1 items-center justify-between gap-2 rounded-xl border border-white/40 bg-white/25 p-3">
            <span className="size-8 rounded-md bg-[conic-gradient(from_120deg,#22d3ee,#a78bfa,#f9a8d4,#22d3ee)] opacity-80" />
            <div className="space-y-1.5">
              <span className="ml-auto block h-1.5 w-10 rounded-full bg-white" />
              <span className="ml-auto block h-1.5 w-8 rounded-full bg-white/60" />
            </div>
          </div>
          <div className="absolute right-3 -bottom-9 flex animate-[cursor-roam_7s_var(--ease-out-soft)_infinite] items-end gap-1">
            <MousePointer2 className="size-6 fill-white text-white drop-shadow" />
            <span className="mb-[-1.25rem] rounded-full bg-white/30 px-3 py-1 text-xs text-white backdrop-blur-md">
              Siz
            </span>
          </div>
        </div>
      </div>
    </GlassWindow>
  );
}

function FollowUpMock() {
  return (
    <GlassWindow>
      <div className="flex items-center justify-end gap-3">
        <div className="relative min-w-0 flex-1 rounded-full border border-white/50 px-4 py-2.5 sm:max-w-[17rem]">
          <span className="relative block animate-[type-in_7s_steps(34)_infinite] truncate text-xs whitespace-nowrap text-white">
            Bu hafta hangi toplantılarım var?
          </span>
        </div>
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-white/50 bg-linear-to-br from-white/40 to-white/5 text-xs font-semibold text-white">
          SK
        </span>
      </div>
      <div className="mt-5 rounded-xl border border-white/25 bg-white/10 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[0.9375rem] font-medium text-white">
            Cael&apos;e bir şey sorun…
            <span className="ml-0.5 inline-block h-4 w-px translate-y-0.5 animate-[caret_1s_steps(1)_infinite] bg-white" />
          </p>
          <span className="inline-flex size-8 items-center justify-center rounded-full border border-white/50 text-white">
            <Send className="size-3.5" />
          </span>
        </div>
        <div className="mt-5 flex items-center gap-2">
          <span className="inline-flex size-8 items-center justify-center rounded-full border border-white/50 text-white">
            <Send className="size-3.5" />
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/50 px-3 py-1.5 text-xs text-white">
            <SlidersHorizontal className="size-3" />
            Araçlar
          </span>
          <span className="ml-auto inline-flex size-8 items-center justify-center rounded-full border border-white/50 text-white">
            <Mic className="size-3.5" />
          </span>
        </div>
      </div>
    </GlassWindow>
  );
}

/** Compact glass panel for the three smaller cards. */
function GlassTile({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-[22rem]">
      <div className="absolute inset-x-[7%] -bottom-4 h-8 rounded-b-[1.25rem] border border-white/15 bg-white/10 backdrop-blur-md" />
      <div className="relative overflow-hidden rounded-[1.25rem] border border-white/35 bg-white/[0.16] p-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_24px_48px_-28px_rgb(0_0_0/0.6)] backdrop-blur-xl sm:p-5">
        {children}
      </div>
    </div>
  );
}

function KnowledgeMock() {
  const sources = [
    { label: "Ürün kataloğu.pdf", approved: true },
    { label: "Fiyat politikası", approved: true },
    { label: "SSS taslağı", approved: false },
  ];
  return (
    <GlassTile>
      <div className="flex items-center gap-2 border-b border-white/20 pb-3">
        <BookOpenCheck className="size-4 text-white" />
        <span className="text-[0.8125rem] font-medium text-white">
          Bilgi kaynakları
        </span>
      </div>
      <ul className="mt-3 space-y-2">
        {sources.map((source, index) => (
          <li
            key={source.label}
            className="flex items-center justify-between gap-2 rounded-lg border border-white/25 bg-white/10 px-3 py-2"
          >
            <span className="flex min-w-0 items-center gap-2">
              <FileText className="size-3.5 shrink-0 text-white/80" />
              <span className="truncate text-xs text-white/90">
                {source.label}
              </span>
            </span>
            {source.approved ? (
              <span
                className="inline-flex shrink-0 animate-[check-in_6s_ease-out_infinite] items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[0.625rem] font-medium text-[#1b1c1e]"
                style={{ animationDelay: `${index * 0.6}s` }}
              >
                <Check className="size-2.5" strokeWidth={3} />
                Onaylı
              </span>
            ) : (
              <span className="shrink-0 rounded-full border border-white/45 px-2 py-0.5 text-[0.625rem] text-white/85">
                İncelemede
              </span>
            )}
          </li>
        ))}
      </ul>
    </GlassTile>
  );
}

function HandoffMock() {
  return (
    <GlassTile>
      <div className="flex items-center justify-between gap-3 rounded-full border border-white/30 bg-white/10 p-1">
        <span className="flex-1 rounded-full px-3 py-1.5 text-center text-xs text-white/70">
          Ajan
        </span>
        <span className="flex-1 rounded-full bg-white px-3 py-1.5 text-center text-xs font-medium text-[#1b1c1e] shadow-[0_6px_14px_-6px_rgb(0_0_0/0.5)]">
          Temsilci
        </span>
      </div>
      <div className="mt-4 flex items-start gap-2.5">
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-white/50 bg-linear-to-br from-white/40 to-white/5 text-[0.625rem] font-semibold text-white">
          AK
        </span>
        <div className="min-w-0 animate-[bubble-in_0.8s_var(--ease-out-soft)_both] rounded-xl rounded-tl-sm border border-white/25 bg-white/10 px-3 py-2">
          <p className="text-xs text-white">Ayşe konuşmayı devraldı</p>
          <p className="mt-0.5 text-[0.625rem] text-white/70">
            Özet ve lead skoru iletildi
          </p>
        </div>
      </div>
      <p className="mt-4 flex items-center gap-2 text-[0.6875rem] text-white/80">
        <span className="size-1.5 animate-[pulse-dot_1.8s_ease-in-out_infinite] rounded-full bg-white" />
        Ajan sessizde
      </p>
    </GlassTile>
  );
}

function AlwaysOnMock() {
  return (
    <GlassTile>
      <div className="flex items-center justify-between border-b border-white/20 pb-3">
        <span className="flex items-center gap-2 text-[0.8125rem] font-medium text-white">
          <Moon className="size-4" />
          Gece 03:12
        </span>
        <span className="rounded-full border border-white/40 px-2 py-0.5 text-[0.625rem] text-white/85">
          Çevrim içi
        </span>
      </div>
      <div className="mt-3 space-y-2">
        <p className="w-fit max-w-[85%] animate-[bubble-in_0.8s_var(--ease-out-soft)_both] rounded-xl rounded-tl-sm bg-white/25 px-3 py-2 text-xs text-white">
          Kurumsal plan için demo alabilir miyim?
        </p>
        <p className="ml-auto w-fit max-w-[85%] animate-[bubble-in_0.8s_var(--ease-out-soft)_0.4s_both] rounded-xl rounded-tr-sm border border-white/25 bg-white/10 px-3 py-2 text-xs text-white">
          Elbette, size uygun saatleri gösteriyorum.
        </p>
        <div className="flex gap-1.5">
          {["Sal 10:00", "Çar 14:30"].map((slot) => (
            <span
              key={slot}
              className="rounded-full border border-white/45 px-2.5 py-1 text-[0.625rem] text-white"
            >
              {slot}
            </span>
          ))}
        </div>
      </div>
    </GlassTile>
  );
}

const minorMocks = [KnowledgeMock, HandoffMock, AlwaysOnMock];

export function GlassCards() {
  return (
    <section
      aria-label="Öne çıkan yetenekler"
      className="mt-2 px-2 sm:mt-3 sm:px-3"
    >
      <div className="mx-auto grid max-w-[86rem] grid-cols-1 gap-2 sm:gap-3 lg:grid-cols-6 lg:px-12">
        {glassCards.map((card, index) => (
          <Reveal key={card.id} y={36} className="h-full lg:col-span-3">
            <article className="group relative isolate flex h-full min-h-[38rem] flex-col justify-between overflow-hidden rounded-[1.75rem] bg-[#1b1c1e] px-5 pt-14 pb-12 sm:rounded-[2rem] sm:px-12 sm:pt-20 sm:pb-16">
              <Dunes variant={index === 0 ? 0 : 1} />
              <div className="transition-transform duration-700 ease-(--ease-out-soft) group-hover:-translate-y-1.5">
                {index === 0 ? <QualifyMock /> : <FollowUpMock />}
              </div>
              <div className="mx-auto mt-16 max-w-[32rem] text-center">
                <h3 className="text-[clamp(1.75rem,1.35rem+1.3vw,2.375rem)] leading-tight font-medium tracking-[-0.035em] text-white">
                  {card.title}
                </h3>
                <p className="mt-4 text-[1.0625rem] leading-relaxed text-white/75">
                  {card.description}
                </p>
              </div>
            </article>
          </Reveal>
        ))}
        {glassMinorCards.map((card, index) => {
          const Mock = minorMocks[index] ?? KnowledgeMock;
          return (
            <Reveal key={card.id} y={36} className="h-full lg:col-span-2">
              <article className="group relative isolate flex h-full min-h-[30rem] flex-col justify-between overflow-hidden rounded-[1.75rem] bg-[#1b1c1e] px-5 pt-12 pb-10 sm:rounded-[2rem] sm:px-8 sm:pt-14 sm:pb-12">
                <Dunes variant={index % 2 === 0 ? 1 : 0} />
                <div className="transition-transform duration-700 ease-(--ease-out-soft) group-hover:-translate-y-1.5">
                  <Mock />
                </div>
                <div className="mx-auto mt-12 max-w-[24rem] text-center">
                  <h3 className="text-[clamp(1.375rem,1.15rem+0.7vw,1.75rem)] leading-tight font-medium tracking-[-0.03em] text-white">
                    {card.title}
                  </h3>
                  <p className="mt-3 text-[0.9375rem] leading-relaxed text-white/75">
                    {card.description}
                  </p>
                </div>
              </article>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
