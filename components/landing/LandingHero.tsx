import {
  BarChart3,
  CalendarCheck2,
  CalendarDays,
  Database,
  Globe,
  Inbox,
  Mail,
  MessageCircle,
  MoreVertical,
  PhoneCall,
  ShoppingBag,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { Avatar } from "@/components/product/Avatar";
import { heroCopy } from "@/data/home-tr";
import { routes } from "@/data/navigation";
import { cn } from "@/lib/cn";

/** Ring radii in rem, measured from the middle of the headline. */
const rings = [20, 30, 40, 52];

/** Channels and tools around the agent; generic icons, not partner logos. */
const orbit: {
  icon: LucideIcon;
  ring: number;
  angle: number;
  color: string;
  wide?: boolean;
}[] = [
  { icon: Globe, ring: 0, angle: 205, color: "text-[#093efe]" },
  { icon: BarChart3, ring: 0, angle: -25, color: "text-[#7c3aed]" },
  { icon: Mail, ring: 1, angle: 194, color: "text-[#ea4335]" },
  { icon: CalendarDays, ring: 1, angle: 140, color: "text-[#1a73e8]" },
  { icon: PhoneCall, ring: 1, angle: -14, color: "text-[#ff5a1f]" },
  { icon: ShoppingBag, ring: 1, angle: 38, color: "text-[#0f9d58]" },
  {
    icon: MessageCircle,
    ring: 2,
    angle: 172,
    color: "text-[#25a244]",
    wide: true,
  },
  { icon: Inbox, ring: 2, angle: 152, color: "text-[#e2445c]", wide: true },
  { icon: Database, ring: 2, angle: 8, color: "text-[#1c2230]", wide: true },
  { icon: Users, ring: 2, angle: 28, color: "text-[#0b8a9a]", wide: true },
];

function position(ring: number, angle: number) {
  const radius = rings[ring] ?? 0;
  const radians = (angle * Math.PI) / 180;
  const x = (radius * Math.cos(radians)).toFixed(2);
  const y = (radius * Math.sin(radians)).toFixed(2);
  return `translate(calc(${x}rem - 50%), calc(${y}rem - 50%))`;
}

/** A thin ring with a short blue stroke travelling round part of it. */
function Arc({ size, from }: { size: number; from: number }) {
  return (
    <span
      className="absolute top-0 left-0 rounded-full"
      style={{
        width: `${size}rem`,
        height: `${size}rem`,
        transform: "translate(-50%, -50%)",
        background: `conic-gradient(from ${from}deg, transparent 0deg, rgb(91 108 255 / 0.75) 14deg, transparent 34deg)`,
        mask: "radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 1px))",
      }}
    />
  );
}

function Decor() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-1/2 -z-10 size-0 animate-[fade-in_1.2s_ease-out_both]"
    >
      {rings.map((radius) => (
        <span
          key={radius}
          className="absolute top-0 left-0 rounded-full border border-[#e7e9ee]"
          style={{
            width: `${radius * 2}rem`,
            height: `${radius * 2}rem`,
            transform: "translate(-50%, -50%)",
          }}
        />
      ))}
      <Arc size={60} from={238} />
      <Arc size={80} from={70} />
      {orbit.map(({ icon: Icon, ring, angle, color, wide }) => (
        <span
          key={`${ring}-${angle}`}
          className={cn(
            "absolute top-0 left-0 hidden size-14 items-center justify-center rounded-full bg-white shadow-[0_10px_24px_-12px_rgb(15_20_30/0.3)] ring-1 ring-black/[0.04] md:flex",
            wide && "md:hidden 2xl:flex",
          )}
          style={{ transform: position(ring, angle) }}
        >
          <Icon className={cn("size-6", color)} strokeWidth={2} />
        </span>
      ))}
    </div>
  );
}

/** Sample notifications only, the kind the team sees as the agent works. */
function ActivityStack() {
  return (
    <div
      role="img"
      aria-label="Örnek bildirimler: bir ziyaretçi konuşma başlattı, bir lead 86 puanla nitelendirildi ve perşembe 14:00 için toplantı ayarlandı."
      className="relative mx-auto mt-[clamp(1.5rem,4.5vh,3.5rem)] w-full max-w-[23rem] animate-[rise_1s_var(--ease-out-soft)_0.55s_both] text-left"
    >
      <span className="absolute inset-x-0 top-6 -z-10 mx-auto h-40 w-[26rem] max-w-[120%] rounded-full bg-[radial-gradient(closest-side,rgb(108_125_255/0.35),transparent)] blur-2xl" />
      <div className="relative z-30 flex items-center gap-3 rounded-2xl border border-[#eceef1] bg-white p-3.5 shadow-[0_18px_40px_-24px_rgb(15_20_30/0.45)]">
        <Avatar initials="AK" tone="amber" className="size-10 text-xs" />
        <div className="min-w-0">
          <p className="truncate text-[0.9375rem]">
            <span className="font-semibold">Ayşe K.</span>{" "}
            <span className="text-body">konuşma başlattı</span>
          </p>
          <p className="text-body mt-0.5 flex items-center gap-1.5 text-[0.8125rem]">
            <span className="size-1.5 rounded-full bg-[#1fa75d]" />
            şimdi · Fiyatlar sayfası
          </p>
        </div>
      </div>
      <div className="relative z-20 mx-3 -mt-1.5 flex items-center gap-3 rounded-2xl border border-[#eceef1] bg-white p-3 shadow-[0_14px_32px_-24px_rgb(15_20_30/0.4)] sm:translate-x-3">
        <span className="relative">
          <Avatar initials="MD" tone="slate" className="size-9 text-xs" />
          <Sparkles className="text-cael absolute -right-1 -bottom-1 size-4 rounded-full bg-white p-0.5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[0.875rem] font-semibold">Mert D.</p>
          <p className="text-body truncate text-[0.8125rem]">
            Lead nitelendirildi · skor 86
          </p>
        </div>
        <MoreVertical className="text-body size-4" />
      </div>
      <div className="relative z-10 mx-7 -mt-1.5 flex [@media(max-height:50rem)]:hidden items-center gap-3 rounded-2xl border border-[#eceef1] bg-white/90 p-3 opacity-80 shadow-[0_10px_24px_-20px_rgb(15_20_30/0.35)] sm:translate-x-6">
        <CalendarCheck2 className="size-5 shrink-0 text-[#1a73e8]" />
        <div className="min-w-0">
          <p className="truncate text-[0.8125rem] font-semibold">
            Toplantı ayarlandı
          </p>
          <p className="text-body truncate text-[0.75rem]">
            Per, 14:00 · takviminize eklendi
          </p>
        </div>
      </div>
    </div>
  );
}

/** Centred hero inside orbit rings: headline, sentence, two actions, live feed. */
export function LandingHero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate -mt-[4.75rem] flex min-h-[100svh] flex-col justify-center overflow-hidden px-4 pt-[6.25rem] pb-6 text-center sm:-mt-20 sm:px-7 sm:pt-[6.5rem]"
    >
      <div>
        <div className="relative">
          <Decor />
          <h1
            id="hero-title"
            className="font-display mx-auto max-w-[20ch] animate-[rise_1s_var(--ease-out-soft)_0.12s_both] text-[clamp(2.25rem,min(1.4rem+3.6vw,7.4vh),4.375rem)] leading-[1.05] font-semibold tracking-[-0.04em] text-balance text-[#14181f]"
          >
            {heroCopy.title}
          </h1>
        </div>
        <p className="text-body mx-auto mt-[clamp(0.75rem,2.2vh,1.5rem)] max-w-[42rem] animate-[rise_1s_var(--ease-out-soft)_0.24s_both] text-[1.0625rem] leading-[1.6] sm:text-[1.125rem]">
          {heroCopy.description}
        </p>

        <div className="mt-[clamp(1.25rem,3.4vh,2.25rem)] flex animate-[rise_1s_var(--ease-out-soft)_0.36s_both] flex-wrap items-center justify-center gap-3">
          <Link
            href={routes.startFree}
            className="bg-ink inline-flex min-h-12 items-center rounded-xl px-6 text-[1rem] font-medium text-white transition-colors hover:bg-[#262a33]"
          >
            {heroCopy.primary}
          </Link>
          <Link
            href={routes.bookDemo}
            className="inline-flex min-h-12 items-center rounded-xl border border-[#e3e6eb] bg-white px-6 text-[1rem] font-medium text-[#1c2230] shadow-[0_4px_14px_-10px_rgb(0_0_0/0.25)] transition-colors hover:bg-[#f6f7f9]"
          >
            {heroCopy.secondary}
          </Link>
        </div>
        <p className="text-body mt-4 animate-[rise_1s_var(--ease-out-soft)_0.44s_both] text-[0.875rem] [@media(max-height:44rem)]:hidden">
          {heroCopy.note}
        </p>

        <ActivityStack />
      </div>
    </section>
  );
}
