import { Bot, CircleCheck, Hand } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { BrowserMockup } from "@/components/ui/BrowserMockup";
import { cn } from "@/lib/cn";

import { Avatar } from "./Avatar";
import { MessageBubble } from "./MessageBubble";

const threads = [
  {
    initials: "MC",
    name: "Maya Chen",
    preview: "40 temsilciye yayabilir miyiz?",
    state: "Nitelikli",
    tone: "violet" as const,
    active: true,
  },
  {
    initials: "LB",
    name: "Leo Brandt",
    preview: "Pipedrive senkronu var mı?",
    state: "YZ ajanı",
    tone: "cyan" as const,
    active: false,
  },
  {
    initials: "PN",
    name: "Priya Nair",
    preview: "Lütfen biri beni arasın",
    state: "Temsilcide",
    tone: "amber" as const,
    active: false,
  },
];

const context = [
  { label: "Şirket", value: "Halden Studio" },
  { label: "Aşama", value: "Nitelikli" },
  { label: "Sahibi", value: "Deniz, Kurumsal" },
  { label: "Kanal", value: "Web sitesi sohbeti" },
];

const activity = [
  "Kurulumu sordu",
  "Skor eşiği geçti",
  "Keşif görüşmesi ayarlandı",
];

/** Three-pane inbox shown on the features page. */
export function AgentDashboardMockup() {
  return (
    <BrowserMockup address="Cael gelen kutusu">
      <div className="grid md:grid-cols-[17rem_1fr] xl:grid-cols-[18rem_1fr_17rem]">
        <div className="border-line bg-mist hidden border-r p-3 md:block">
          <p className="flex items-center justify-between px-3 py-2 font-medium">
            Konuşmalar
            <span className="text-body text-sm">3 açık</span>
          </p>
          <ul className="space-y-1.5">
            {threads.map((thread) => (
              <li
                key={thread.name}
                className={cn(
                  "flex gap-3 rounded-2xl p-3",
                  thread.active && "bg-paper shadow-card",
                )}
              >
                <Avatar
                  initials={thread.initials}
                  tone={thread.active ? "slate" : "cyan"}
                />
                <span className="min-w-0">
                  <span className="block font-semibold">{thread.name}</span>
                  <span className="text-body block text-sm leading-snug">
                    {thread.preview}
                  </span>
                  <Badge tone={thread.tone} className="mt-2">
                    {thread.state}
                  </Badge>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col p-5 sm:p-7">
          <div className="border-line flex flex-wrap items-center justify-between gap-3 border-b pb-4">
            <span className="flex items-center gap-3">
              <Avatar initials="MC" />
              <span>
                <span className="block leading-tight font-semibold">
                  Maya Chen
                </span>
                <span className="text-body text-sm">Lead skoru 86</span>
              </span>
            </span>
            <span className="bg-ink text-paper inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold">
              <Hand className="size-4" />
              Devral
            </span>
          </div>
          <div className="space-y-3 pt-5">
            <p className="text-body flex items-center justify-center gap-2 text-sm">
              <Bot className="size-4" />
              Ziyaretçiye bunun bir YZ ajanı olduğu söylendi
            </p>
            <MessageBubble from="visitor">
              Bu çeyrekte 40 temsilciye yayabilir miyiz?
            </MessageBubble>
            <MessageBubble from="agent" source="Kurulum rehberi">
              Evet. Ekipler tek kanalla başlar, sonra diğerlerini ekler.
              Hedeflediğiniz bir tarih var mı?
            </MessageBubble>
            <MessageBubble from="visitor">
              Mart lansmanımızdan önce. Biri bize gösterebilir mi?
            </MessageBubble>
            <MessageBubble from="agent" source="Deniz’in takvimi">
              Deniz perşembe 14:00’te müsait. Ayarlayayım mı?
            </MessageBubble>
          </div>
          <div className="border-violet/30 bg-violet-soft mt-5 rounded-2xl border p-4">
            <p className="text-violet-ink text-sm font-semibold">
              Önerilen sonraki adım
            </p>
            <p className="mt-1 text-[0.9375rem]">
              Deniz’e bilgi notunu gönderin ve perşembe 14:00’ü onaylayın.
            </p>
          </div>
        </div>

        <div className="border-line bg-mist hidden border-l p-5 xl:block">
          <p className="font-medium">Lead bağlamı</p>
          <dl className="mt-3 space-y-3">
            {context.map((item) => (
              <div key={item.label}>
                <dt className="text-body text-sm">{item.label}</dt>
                <dd className="font-semibold">{item.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 font-medium">Etkinlik</p>
          <ul className="mt-2 space-y-2.5">
            {activity.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2 text-[0.9375rem] leading-snug"
              >
                <CircleCheck className="text-mint-ink mt-0.5 size-4 shrink-0" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </BrowserMockup>
  );
}
