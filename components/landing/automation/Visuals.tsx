import {
  Award,
  Bot,
  CalendarDays,
  Check,
  ChevronDown,
  Copy,
  Folder,
  Globe2,
  Link2,
  Mail,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Sparkles,
  Users,
} from "lucide-react";

import { cn } from "@/lib/cn";

/*
 * Product illustrations for the home page. Every number, name and time in
 * them is sample data; the page says so in each figure's text alternative.
 */

const panel =
  "relative h-full overflow-hidden rounded-[1rem] bg-[#f4f4f5] ring-1 ring-black/[0.03]";
const sheet =
  "rounded-xl bg-white shadow-[0_1px_2px_rgb(16_18_20/0.06),0_14px_32px_-22px_rgb(16_18_20/0.35)] ring-1 ring-black/[0.05]";

/* Hero bento ----------------------------------------------------------- */

export function ChannelTiles() {
  const tiles = [
    { icon: Globe2, color: "text-[#1a73e8]" },
    { icon: MessageCircle, color: "text-[#25a244]" },
    { icon: Mail, color: "text-[#ea4335]" },
  ];
  return (
    <div aria-hidden="true" className="flex gap-2">
      {tiles.map(({ icon: Icon, color }, index) => (
        <span
          key={index}
          className={cn(
            "grid size-10 place-items-center rounded-[0.7rem] bg-white shadow-[0_1px_2px_rgb(0_0_0/0.06),0_6px_14px_-8px_rgb(0_0_0/0.25)] ring-1 ring-black/[0.05]",
            color,
          )}
        >
          <Icon className="size-[1.125rem]" strokeWidth={2.2} />
        </span>
      ))}
    </div>
  );
}

/** Black tile: a field of points with the approved-sources folder in it. */
export function SourcesTile() {
  return (
    <div aria-hidden="true" className="absolute inset-0">
      <div className="absolute inset-0 [background-image:radial-gradient(rgb(255_255_255/0.7)_1px,transparent_1.4px)] [background-size:7px_7px] [mask-image:radial-gradient(ellipse_70%_80%_at_85%_55%,black_15%,transparent_70%)]" />
      <div className="absolute top-1/2 left-[28%] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5">
        <span className="grid size-14 place-items-center rounded-2xl bg-[linear-gradient(160deg,#4f8dff,#1446d8)] shadow-[0_0_40px_-4px_rgb(60_120_255/0.8)]">
          <Folder className="size-7 fill-white/25 text-white" />
        </span>
        <span className="text-[0.6875rem] font-medium text-white/80">
          kaynaklar
        </span>
      </div>
    </div>
  );
}

/** Wide gradient tile: people around the conversation, with small bubbles. */
export function PeopleCloud() {
  const people = [
    { initials: "EK", bg: "bg-[#f4c7a1]", pos: "top-[16%] right-[30%]" },
    {
      initials: "MO",
      bg: "bg-[#2f3b4c] text-white",
      pos: "top-[46%] right-[10%]",
    },
    { initials: "AY", bg: "bg-[#ffd48a]", pos: "bottom-[12%] right-[38%]" },
  ];
  return (
    <div aria-hidden="true" className="absolute inset-0">
      <span className="absolute top-[22%] right-[18%] h-6 w-14 rounded-full rounded-bl-sm bg-white/80" />
      <span className="absolute bottom-[30%] right-[24%] h-5 w-10 rounded-full rounded-br-sm bg-white/70" />
      <span className="absolute top-[58%] right-[44%] h-4 w-8 rounded-full rounded-tr-sm bg-white/60" />
      {people.map(({ initials, bg, pos }) => (
        <span
          key={initials}
          className={cn(
            "absolute grid size-11 place-items-center rounded-full border-[3px] border-white text-xs font-semibold shadow-[0_10px_24px_-10px_rgb(0_0_0/0.35)]",
            bg,
            pos,
          )}
        >
          {initials}
        </span>
      ))}
    </div>
  );
}

/* Feature cards --------------------------------------------------------- */

export function WorkflowVisual() {
  return (
    <div aria-hidden="true" className={panel}>
      <div className="flex justify-center gap-16 pt-7">
        {[
          { icon: Users, label: "Ziyaretçi" },
          { icon: Bot, label: "Cael ajanı" },
        ].map(({ icon: Icon, label }) => (
          <div key={label} className="flex flex-col items-center gap-1.5">
            <span
              className={cn(
                sheet,
                "grid size-11 place-items-center rounded-full",
              )}
            >
              <Icon className="size-[1.125rem]" />
            </span>
            <span className="text-[0.6875rem] font-medium">{label}</span>
          </div>
        ))}
      </div>
      <svg
        className="absolute top-[3.6rem] left-1/2 h-10 w-40 -translate-x-1/2"
        viewBox="0 0 160 40"
        fill="none"
      >
        <path
          d="M28 4 C28 30, 132 10, 132 36"
          stroke="#c9ccd1"
          strokeDasharray="3 4"
        />
      </svg>
      <div className={cn(sheet, "mx-auto mt-5 w-[82%] max-w-[22rem] p-3")}>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-[0.75rem] font-medium">
            <Sparkles className="size-3.5 text-[#1446d8]" />
            Lead nitelendirme
          </span>
          <span className="rounded-full bg-[#e9f6dc] px-2 py-0.5 text-[0.625rem] font-medium text-[#33702a]">
            Aktif
          </span>
        </div>
        <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-[#f6f6f7] px-2.5 py-2 text-[0.6875rem] text-[#5d6168]">
          <span className="size-1.5 rounded-full bg-[#1446d8]" />
          Niyet algılandı
          <span className="ml-auto font-medium text-[#14161a]">
            Toplantı öner
          </span>
        </div>
        <div className="mt-2 flex items-center gap-2 border-t border-[#eeeff1] pt-2.5 text-[0.75rem] font-medium">
          <CalendarDays className="size-3.5 text-[#e2445c]" />
          Takvime ekle
          <span className="ml-auto text-[0.625rem] font-normal text-[#8a8e95]">
            Takvim
          </span>
        </div>
      </div>
    </div>
  );
}

export function AnalyticsVisual() {
  const line =
    "M0 96 L40 84 L80 90 L120 66 L160 74 L200 58 L240 70 L280 40 L320 52 L360 30 L400 46 L440 26 L480 38 L520 20";
  return (
    <div aria-hidden="true" className={cn(panel, "p-4")}>
      <div className={cn(sheet, "flex h-full flex-col p-4")}>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[0.6875rem] text-[#8a8e95]">Konuşmalar</p>
            <p className="mt-0.5 text-[1.375rem] leading-none font-semibold tracking-[-0.02em]">
              1.284
            </p>
          </div>
          <span className="flex items-center gap-1 rounded-md bg-[#f6f6f7] px-2 py-1 text-[0.625rem] text-[#5d6168]">
            Son 30 gün <ChevronDown className="size-3" />
          </span>
        </div>
        <div className="relative mt-3 flex-1">
          <svg
            viewBox="0 0 520 110"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
          >
            <defs>
              <linearGradient id="analytics-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#7cc7ff" stopOpacity="0.55" />
                <stop offset="1" stopColor="#7cc7ff" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[22, 55, 88].map((y) => (
              <line
                key={y}
                x1="0"
                x2="520"
                y1={y}
                y2={y}
                stroke="#eceef1"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <path d={`${line} L520 110 L0 110 Z`} fill="url(#analytics-fill)" />
            <path
              d={line}
              fill="none"
              stroke="#3aa0f2"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
            <line
              x1="280"
              x2="280"
              y1="0"
              y2="110"
              stroke="#14161a"
              strokeDasharray="3 4"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span className="absolute top-[36%] left-[53.8%] size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#14161a] bg-white" />
          <span className="absolute top-0 left-[53.8%] -translate-x-1/2 rounded-md bg-[#14161a] px-1.5 py-0.5 text-[0.5625rem] whitespace-nowrap text-white">
            18 Kas · 64
          </span>
        </div>
        <div className="mt-2 flex justify-between text-[0.5625rem] text-[#9a9ea5]">
          {["Ağu", "Eyl", "Eki", "Kas", "Ara"].map((month) => (
            <span key={month}>{month}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function TeamVisual() {
  const pins = [
    {
      initials: "EK",
      bg: "bg-[#f4c7a1]",
      left: "18%",
      top: "26%",
      stem: "h-12",
    },
    {
      initials: "MO",
      bg: "bg-[#2f3b4c] text-white",
      left: "38%",
      top: "12%",
      stem: "h-16",
    },
    {
      initials: "AY",
      bg: "bg-[#ffd48a]",
      left: "60%",
      top: "20%",
      stem: "h-14",
    },
    {
      initials: "SD",
      bg: "bg-[#cfd8ff]",
      left: "80%",
      top: "30%",
      stem: "h-10",
    },
  ];
  return (
    <div aria-hidden="true" className={panel}>
      {pins.map(({ initials, bg, left, top, stem }) => (
        <span
          key={initials}
          className="absolute flex -translate-x-1/2 flex-col items-center"
          style={{ left, top }}
        >
          <span
            className={cn(
              "grid size-9 place-items-center rounded-full border-[3px] border-white text-[0.625rem] font-semibold shadow-[0_8px_18px_-8px_rgb(0_0_0/0.4)]",
              bg,
            )}
          >
            {initials}
          </span>
          <span className={cn("w-px bg-[#cfd2d7]", stem)} />
          <span className="size-1.5 rounded-full bg-[#9ea2a9]" />
        </span>
      ))}
      <span className="absolute bottom-6 left-1/2 inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#14161a] py-2 pr-4 pl-2 text-[0.75rem] font-medium whitespace-nowrap text-white shadow-[0_12px_24px_-12px_rgb(0_0_0/0.6)]">
        <span className="grid size-5 place-items-center rounded-full bg-white/15">
          <Users className="size-3" />
        </span>
        Ekibe devret
      </span>
    </div>
  );
}

export function ScheduleVisual() {
  const days = ["Pzt", "Sal", "Çar", "Per"];
  return (
    <div aria-hidden="true" className={cn(panel, "p-4")}>
      <div className={cn(sheet, "h-full p-3")}>
        <div className="flex items-center justify-between">
          <p className="text-[0.75rem] font-semibold">Görüşme takvimi</p>
          <MoreHorizontal className="size-4 text-[#9a9ea5]" />
        </div>
        <div className="mt-2 grid grid-cols-4 gap-1.5 border-b border-[#eeeff1] pb-1.5 text-[0.5625rem] text-[#8a8e95]">
          {days.map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
        <div className="relative mt-1.5 grid h-[calc(100%-3.5rem)] grid-cols-4 gap-1.5">
          {days.map((day) => (
            <span
              key={day}
              className="border-r border-dashed border-[#eeeff1] last:border-0"
            />
          ))}
          <span className="absolute top-[6%] left-0 w-[46%] rounded-md border-l-2 border-[#4caf50] bg-[#e4f5dc] px-1.5 py-1 text-[0.5625rem] leading-tight font-medium text-[#2f5d24]">
            Demo · Ayşe K.
          </span>
          <span className="absolute top-[40%] left-[26%] w-[46%] rounded-md border-l-2 border-[#e2445c] bg-[#fde3e6] px-1.5 py-1 text-[0.5625rem] leading-tight font-medium text-[#8a2131]">
            Takip · Mert D.
          </span>
          <span className="absolute top-[70%] left-[52%] w-[46%] rounded-md border-l-2 border-[#1a73e8] bg-[#e1edfd] px-1.5 py-1 text-[0.5625rem] leading-tight font-medium text-[#174a8c]">
            Teklif · Ece S.
          </span>
        </div>
      </div>
    </div>
  );
}

export function InsightVisual() {
  const bars = [30, 42, 38, 55, 62, 74, 88];
  return (
    <div aria-hidden="true" className={cn(panel, "p-4")}>
      <div className={cn(sheet, "flex h-full flex-col p-3")}>
        <div className="flex items-center justify-between">
          <p className="text-[0.75rem] font-semibold">Nitelikli lead eğilimi</p>
          <MoreHorizontal className="size-4 text-[#9a9ea5]" />
        </div>
        <div className="mt-1 flex gap-3 text-[0.5625rem] text-[#8a8e95]">
          <span className="flex items-center gap-1">
            <span className="size-1.5 rounded-full bg-[#7cb342]" /> Nitelikli
          </span>
          <span className="flex items-center gap-1">
            <span className="size-1.5 rounded-full bg-[#cfe6b4]" /> Tüm
            konuşmalar
          </span>
        </div>
        <div className="mt-3 flex flex-1 items-end gap-1.5">
          {bars.map((height, index) => (
            <span
              key={index}
              className="relative flex-1 rounded-t-md bg-[#e5f1d8]"
              style={{ height: `${Math.min(height + 10, 100)}%` }}
            >
              <span
                className="absolute inset-x-0 bottom-0 rounded-t-md bg-[linear-gradient(#9ccc65,#6ea83a)]"
                style={{
                  height: `${(height / Math.min(height + 10, 100)) * 100}%`,
                }}
              />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/* Step cards ------------------------------------------------------------ */

export function SignupVisual() {
  return (
    <div aria-hidden="true" className={cn(sheet, "w-full max-w-[17rem] p-4")}>
      <p className="text-center text-[0.9375rem] font-semibold">Hızlı kayıt</p>
      <span className="mt-3 flex h-9 items-center justify-center gap-2 rounded-lg ring-1 ring-[#e4e5e8] text-[0.6875rem] font-medium">
        <Mail className="size-3.5 text-[#ea4335]" />
        İş e-postasıyla devam et
      </span>
      <span className="my-2.5 flex items-center gap-2 text-[0.5625rem] text-[#9a9ea5]">
        <span className="h-px flex-1 bg-[#eceef1]" />
        veya
        <span className="h-px flex-1 bg-[#eceef1]" />
      </span>
      <span className="flex h-9 items-center justify-between rounded-lg bg-[#f6f6f7] pl-3 text-[0.625rem] text-[#9a9ea5]">
        ad@sirketiniz.com
        <span className="m-1 rounded-md bg-[#14161a] px-3 py-1.5 font-medium text-white">
          Kayıt ol
        </span>
      </span>
    </div>
  );
}

export function SourceVisual() {
  return (
    <div aria-hidden="true" className={cn(sheet, "w-full max-w-[17rem] p-4")}>
      <p className="text-center text-[0.9375rem] font-semibold">
        Bilgi kaynağı
      </p>
      <span className="mt-3 flex h-9 items-center gap-2 rounded-lg px-3 ring-1 ring-[#e4e5e8] text-[0.6875rem]">
        <Link2 className="size-3.5 text-[#8a8e95]" />
        sirketiniz.com/sss
        <Copy className="ml-auto size-3.5 text-[#8a8e95]" />
      </span>
      <span className="my-2.5 flex items-center gap-2 text-[0.5625rem] text-[#9a9ea5]">
        <span className="h-px flex-1 bg-[#eceef1]" />
        veya
        <span className="h-px flex-1 bg-[#eceef1]" />
      </span>
      <span className="flex h-9 items-center gap-2 rounded-lg px-3 ring-1 ring-[#e4e5e8] text-[0.6875rem]">
        <Plus className="size-3.5 text-[#8a8e95]" />
        Belge yükle
        <span className="ml-auto flex h-4 w-7 items-center rounded-full bg-[#4caf50] p-0.5">
          <span className="ml-auto size-3 rounded-full bg-white" />
        </span>
      </span>
      <span className="mt-3 flex h-9 items-center justify-center rounded-lg bg-[#14161a] text-[0.6875rem] font-medium text-white">
        Kaydet ve devam et
      </span>
    </div>
  );
}

export function LaunchVisual() {
  return (
    <div
      aria-hidden="true"
      className={cn(sheet, "w-full max-w-[17rem] p-4 text-center")}
    >
      <span className="mx-auto grid size-14 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#ffe08a,#e0a526)] shadow-[0_10px_22px_-10px_rgb(224_165_38/0.8)] ring-4 ring-[#fff4d6]">
        <Award className="size-7 text-white" />
      </span>
      <p className="mt-2.5 text-[0.9375rem] font-semibold">Yayında</p>
      <p className="text-[0.625rem] text-[#8a8e95]">Kurulum ilerlemesi</p>
      <div className="mt-4 flex justify-between text-[0.625rem]">
        <span className="font-medium">Hazırlık</span>
        <span className="text-[#8a8e95]">4/4 adım</span>
      </div>
      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[#eef3e6]">
        <span className="block h-full w-full rounded-full bg-[linear-gradient(90deg,#9ccc65,#6ea83a)]" />
      </span>
      <span className="mt-3 flex items-center justify-center gap-1.5 text-[0.625rem] text-[#33702a]">
        <Check className="size-3" /> Ajan canlı yanıt veriyor
      </span>
    </div>
  );
}
