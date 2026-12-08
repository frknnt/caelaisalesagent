"use client";

import {
  Bell,
  CalendarCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Hand,
  LayoutGrid,
  Lock,
  Mic,
  PanelLeft,
  RotateCw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { useRef } from "react";

import { commandCopy } from "@/data/home-tr";
import { gsap, MOTION_OK, MOTION_OK_DESKTOP, useGSAP } from "@/lib/gsap";

const leads = [
  {
    title: "Kurumsal paket talebi",
    company: "Arda Lojistik",
    score: 86,
    level: "Yüksek",
    channel: "Web",
  },
  {
    title: "Demo isteği",
    company: "Nova Klinik",
    score: 72,
    level: "Orta",
    channel: "WhatsApp",
  },
];

export function CommandCenter() {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK_DESKTOP, () => {
        gsap.fromTo(
          "[data-window]",
          { scale: 0.86, rotationX: 14, y: 60, transformPerspective: 1800 },
          {
            scale: 1,
            rotationX: 0,
            y: 0,
            ease: "none",
            scrollTrigger: {
              trigger: "[data-window]",
              start: "top 95%",
              end: "top 25%",
              scrub: 0.8,
            },
          },
        );
      });
      mm.add(MOTION_OK, () => {
        gsap.from("[data-command-head] > *", {
          opacity: 0,
          y: 28,
          duration: 0.9,
          stagger: 0.12,
          ease: "power3.out",
          clearProps: "opacity,transform",
          scrollTrigger: { trigger: ref.current, start: "top 80%", once: true },
        });
        gsap.from("[data-bubble]", {
          opacity: 0,
          y: 14,
          scale: 0.97,
          duration: 0.6,
          stagger: 0.55,
          ease: "power3.out",
          clearProps: "opacity,transform",
          scrollTrigger: {
            trigger: "[data-chat]",
            start: "top 80%",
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
      aria-labelledby="command-title"
      className="mt-16 px-2 sm:mt-20 sm:px-3"
    >
      <div className="mx-auto max-w-[86rem] lg:px-12">
        <div className="relative isolate overflow-hidden rounded-[1.75rem] bg-[#1b1c1f] px-3 pt-20 pb-3 sm:rounded-[2rem] sm:px-8 sm:pt-28 sm:pb-8 lg:px-14 lg:pb-14">
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-[radial-gradient(70rem_34rem_at_50%_-16%,#b2b3b7_0%,#5c5d61_36%,#2d2e32_62%,#1b1c1f_100%)]"
          />
          <div data-command-head className="mx-auto max-w-2xl px-3 text-center">
            <h2
              id="command-title"
              className="text-[clamp(2.25rem,1.5rem+2.8vw,4rem)] leading-[1.04] font-medium tracking-[-0.04em] text-white"
            >
              {commandCopy.title}
            </h2>
            <p className="mx-auto mt-5 max-w-md text-[1.0625rem] leading-relaxed text-white/80">
              {commandCopy.description}
            </p>
          </div>

          <div
            data-window
            aria-hidden="true"
            className="mt-14 origin-top overflow-hidden rounded-[1.25rem] border border-white/15 bg-[#2b2c30]/80 text-white shadow-[0_40px_80px_-30px_rgb(0_0_0/0.7)] backdrop-blur-xl sm:mt-16"
          >
            {/* Window chrome */}
            <div className="flex items-center gap-4 border-b border-white/10 px-4 py-3 sm:px-5">
              <div className="flex gap-1.5">
                <span className="size-3 rounded-full bg-[#ff5f57]" />
                <span className="size-3 rounded-full bg-[#febc2e]" />
                <span className="size-3 rounded-full bg-[#28c840]" />
              </div>
              <div className="hidden items-center gap-3 text-white/60 sm:flex">
                <PanelLeft className="size-4" />
                <ChevronLeft className="size-4" />
                <ChevronRight className="size-4" />
              </div>
              <div className="mx-auto flex min-w-0 items-center gap-2 rounded-lg bg-white/10 px-4 py-1.5 text-xs text-white/70 sm:w-80">
                <Lock className="size-3" />
                <span className="truncate">app.cael.ai/gelen-kutusu</span>
                <RotateCw className="ml-auto size-3" />
              </div>
              <div className="hidden items-center gap-3 text-white/60 sm:flex">
                <Download className="size-4" />
                <LayoutGrid className="size-4" />
              </div>
            </div>

            {/* Toolbar */}
            <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
              <span className="inline-flex size-9 items-center justify-center rounded-full bg-linear-to-br from-[#d7d8db] to-[#8d8f94] text-xs font-semibold text-[#1b1c1f]">
                SK
              </span>
              <div className="leading-tight">
                <p className="text-sm font-medium">Selin Kaya</p>
                <p className="text-xs text-white/55">Satış müdürü</p>
              </div>
              <Settings className="ml-2 hidden size-4 text-white/50 md:block" />
              <span className="ml-4 hidden rounded-md border border-white/25 px-2.5 py-1 font-mono text-[0.6875rem] tracking-[0.12em] md:inline">
                CAEL
              </span>
              <span className="ml-2 hidden items-center gap-2 rounded-full bg-white/10 py-1 pr-3 pl-1 text-xs text-white/75 lg:inline-flex">
                <span className="relative inline-flex h-4 w-7 items-center rounded-full bg-[#3ccf7f] px-0.5">
                  <span className="ml-auto size-3 rounded-full bg-white" />
                </span>
                Ajan aktif
              </span>
              <div className="ml-auto flex items-center gap-3">
                <span className="hidden items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs text-white/55 md:flex">
                  <Search className="size-3.5" />
                  Konuşmalarda ara…
                </span>
                <Bell className="size-4 text-white/60" />
                <span className="hidden items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs sm:inline-flex">
                  <Download className="size-3.5" />
                  Dışa aktar
                </span>
              </div>
            </div>

            {/* Body */}
            <div className="grid gap-4 p-4 sm:p-5 md:grid-cols-[1fr_1.35fr] lg:grid-cols-[0.95fr_1.25fr_1.3fr]">
              <div className="hidden flex-col gap-4 lg:flex">
                <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.06] p-5">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-white/15">
                      <Sparkles className="size-4" />
                    </span>
                    <div className="text-sm leading-snug">
                      <p className="text-white/60">Cael asistan</p>
                      <p className="mt-0.5">
                        Bugün 12 sıcak lead var. Önce hangisine bakalım?
                      </p>
                    </div>
                  </div>
                  <div className="relative mt-6 h-20 overflow-hidden">
                    <svg
                      viewBox="0 0 800 80"
                      preserveAspectRatio="none"
                      className="absolute inset-y-0 left-0 h-full w-[200%] animate-[wave-drift_9s_linear_infinite]"
                    >
                      {[0, 1, 2, 3].map((line) => (
                        <path
                          key={line}
                          d={`M0 ${40 + line * 4} C 100 ${8 + line * 6}, 100 ${72 - line * 5}, 200 ${40 + line * 4} S 300 ${10 + line * 7}, 400 ${40 + line * 4} S 500 ${70 - line * 6}, 600 ${40 + line * 4} S 700 ${12 + line * 6}, 800 ${40 + line * 4}`}
                          fill="none"
                          stroke={
                            ["#c9a7ff", "#8fb8ff", "#ff9fcf", "#ffffff"][line]
                          }
                          strokeOpacity={0.75 - line * 0.12}
                          strokeWidth={1.4}
                        />
                      ))}
                    </svg>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
                    <p className="text-white/55">Açık konuşma</p>
                    <p className="mt-1 font-mono text-2xl">38</p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
                    <p className="text-white/55">Devredilen</p>
                    <p className="mt-1 font-mono text-2xl">5</p>
                  </div>
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-lg font-medium">
                    Bugünün sıcak lead&apos;leri
                  </p>
                  <span className="inline-flex size-6 items-center justify-center rounded-md bg-white/10">
                    <ChevronDown className="size-3.5" />
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <div className="flex rounded-full bg-white/10 p-1">
                    <span className="rounded-full bg-white px-3 py-1 font-medium text-[#1b1c1f]">
                      Kanban
                    </span>
                    <span className="px-3 py-1 text-white/70">Tablo</span>
                    <span className="px-3 py-1 text-white/70">Takvim</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-white/75">
                    <SlidersHorizontal className="size-3.5" />
                    Filtre
                    <span className="inline-flex size-4 items-center justify-center rounded-full bg-white/20 text-[0.625rem]">
                      2
                    </span>
                  </span>
                </div>
                <ul className="mt-4 space-y-3">
                  {leads.map((lead, index) => (
                    <li
                      key={lead.company}
                      className={`rounded-2xl border border-white/10 bg-white/[0.07] p-4 ${index === 1 ? "opacity-60" : ""}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-medium">
                          {lead.title}: {lead.company}
                        </p>
                        <span className="shrink-0 font-mono text-2xl leading-none">
                          {lead.score}
                        </span>
                      </div>
                      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                        <dt className="text-white/55">Skor:</dt>
                        <dd>{lead.level}</dd>
                        <dt className="text-white/55">Kanal:</dt>
                        <dd>{lead.channel}</dd>
                      </dl>
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-linear-to-r from-[#8fb8ff] to-[#c9a7ff]"
                          style={{ width: `${lead.score}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div
                data-chat
                className="relative flex min-w-0 gap-3 rounded-2xl bg-[#ececee] p-3 text-[#1b1c1f] md:col-span-2 lg:col-span-1"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-2.5 text-[0.8125rem] leading-snug">
                  <p className="flex items-center gap-2 px-1 pt-1 text-xs font-medium text-[#55575d]">
                    <span className="size-2 animate-[pulse-dot_1.6s_ease-in-out_infinite] rounded-full bg-[#22b26b]" />
                    Canlı konuşma · Web
                  </p>
                  <p
                    data-bubble
                    className="max-w-[85%] rounded-2xl rounded-bl-md bg-[#1b1c1f] px-3.5 py-2.5 text-white"
                  >
                    40 kişilik ekip için kurumsal paket fiyatı nedir?
                  </p>
                  <p
                    data-bubble
                    className="max-w-[88%] self-end rounded-2xl rounded-br-md bg-white px-3.5 py-2.5 shadow-sm"
                  >
                    Merhaba! Ben Cael&apos;in yapay zekâ asistanıyım. Güncel
                    fiyatı sisteminizden kontrol ediyorum.
                  </p>
                  <span
                    data-bubble
                    className="inline-flex w-fit items-center gap-1.5 self-end rounded-full bg-[#dff3e8] px-2.5 py-1 text-[0.6875rem] font-medium text-[#0c724c]"
                  >
                    <ShieldCheck className="size-3" />
                    Fiyat sistemden doğrulandı
                  </span>
                  <p
                    data-bubble
                    className="max-w-[88%] self-end rounded-2xl rounded-br-md bg-white px-3.5 py-2.5 shadow-sm"
                  >
                    Ekibiniz için özel teklif hazırlanabilir. Perşembe
                    14:00&apos;te kısa bir görüşme uygun mu?
                  </p>
                  <p
                    data-bubble
                    className="max-w-[85%] rounded-2xl rounded-bl-md bg-[#1b1c1f] px-3.5 py-2.5 text-white"
                  >
                    Olur, uygun.
                  </p>
                  <span
                    data-bubble
                    className="inline-flex w-fit items-center gap-1.5 self-end rounded-full bg-white px-2.5 py-1 text-[0.6875rem] font-medium shadow-sm"
                  >
                    <CalendarCheck className="size-3" />
                    Toplantı takvime eklendi · Per 14:00
                  </span>
                </div>
                <div className="flex flex-col items-center gap-2.5 rounded-xl bg-white/70 p-1.5">
                  {[LayoutGrid, Mic, Settings].map((Icon, index) => (
                    <span
                      key={index}
                      className="inline-flex size-8 items-center justify-center rounded-full bg-[#dcdde0] text-[#55575d]"
                    >
                      <Icon className="size-3.5" />
                    </span>
                  ))}
                  <span className="mt-auto inline-flex size-8 items-center justify-center rounded-full bg-[#e5484d] text-white">
                    <Hand className="size-3.5" />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
