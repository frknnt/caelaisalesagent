import { ArrowUpRight, Ban, Plus, Trash2 } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/cn";
import {
  agentStatusLabels,
  type AgentStatus,
} from "@/lib/workspace/assistant-hub";
import { lineDefinitions } from "@/lib/workspace/assistant-line";
import type {
  AssistantCard,
  AssistantSlots,
} from "@/lib/workspace/assistant-list";

import { initials } from "../AppShell";
import { CreateAgentDialog } from "./CreateAgentDialog";

const number = new Intl.NumberFormat("tr-TR");
const relative = new Intl.RelativeTimeFormat("tr-TR", { numeric: "auto" });

function ago(value: string, now: Date) {
  const minutes = Math.round((Date.parse(value) - now.getTime()) / 60_000);
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relative.format(hours, "hour");
  return relative.format(Math.round(hours / 24), "day");
}

const statusTone: Record<AgentStatus, string> = {
  live: "bg-cael-soft text-cael-ink",
  draft: "bg-amber-soft text-amber-ink",
  stopped: "bg-rose-soft text-rose-ink",
  none: "bg-mist text-body",
};

const counted = (value: number | null) =>
  value === null ? "—" : number.format(value);

function AssistantTile({
  card,
  now,
  canDelete,
}: {
  card: AssistantCard;
  now: Date;
  canDelete: boolean;
}) {
  const lineLabel = card.line ? lineDefinitions[card.line].label : null;
  const subtitle = [
    lineLabel,
    card.name === card.siteName ? null : card.siteName,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="flex min-w-0 flex-col">
      <Link
        href={`/app/overview?site=${encodeURIComponent(card.siteId)}`}
        className={cn(
          "border-line bg-paper hover:border-edge focus-ring flex min-h-[15rem] flex-1 flex-col rounded-[1.25rem] border p-5 transition-colors",
          card.status === "live" && "border-t-2 border-t-ink",
        )}
      >
        <span className="flex items-start justify-between gap-3">
          <span
            aria-hidden="true"
            className="bg-mist grid size-12 shrink-0 place-items-center rounded-full text-sm font-semibold"
          >
            {initials(card.name)}
          </span>
          <span className="flex min-w-0 flex-col items-end gap-1.5">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                statusTone[card.status],
              )}
            >
              {card.status === "live" ? (
                <span
                  aria-hidden="true"
                  className="bg-cael-ink size-1.5 rounded-full"
                />
              ) : null}
              {agentStatusLabels[card.status]}
            </span>
            {card.model ? (
              <span className="border-line text-body max-w-full truncate rounded-full border px-2 py-0.5 text-[0.6875rem] font-semibold">
                {card.model}
              </span>
            ) : null}
          </span>
        </span>
        <span className="mt-4 block truncate font-semibold">{card.name}</span>
        <span className="text-body block truncate text-sm">
          {subtitle || "\u00a0"}
        </span>
        <dl className="divide-line mt-auto divide-y pt-4 text-xs">
          {[
            ["Konuşma", counted(card.conversations)],
            ["Onaylı kaynak", counted(card.approvedSources)],
            ["Güncellendi", ago(card.updatedAt, now)],
          ].map(([label, value]) => (
            <div
              key={label}
              className="flex items-baseline justify-between gap-3 py-2"
            >
              <dt className="text-body">{label}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </Link>
      {canDelete ? (
        <Link
          href={`/app/danger-zone?site=${encodeURIComponent(card.siteId)}#delete`}
          aria-label={`${card.name} temsilcisini sil`}
          className="focus-ring text-body mt-1 inline-flex min-h-11 items-center gap-1.5 self-end rounded-full px-3 text-xs font-semibold hover:text-red-700"
        >
          <Trash2 aria-hidden="true" className="size-4" />
          Sil
        </Link>
      ) : null}
    </li>
  );
}

function LimitTile({
  planName,
  limit,
}: {
  planName: string | null;
  limit: number | null;
}) {
  return (
    <li className="bg-mist flex min-h-[15rem] flex-col items-center justify-center gap-3 rounded-[1.25rem] px-5 py-8 text-center">
      <span
        aria-hidden="true"
        className="bg-paper grid size-12 place-items-center rounded-full"
      >
        <Ban className="size-5" />
      </span>
      <p className="font-semibold">Temsilci sınırına ulaştınız</p>
      <p className="text-body max-w-[16rem] text-sm">
        {planName && limit !== null
          ? `${planName} planı ${number.format(limit)} temsilci içerir.`
          : "Planınızdaki temsilci hakkı doldu."}{" "}
        Daha fazlası için planınızı yükseltin.
      </p>
      <Link
        href="/app/plans"
        className="bg-ink focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-white hover:bg-black"
      >
        Planları gör
        <ArrowUpRight aria-hidden="true" className="size-4" />
      </Link>
    </li>
  );
}

/**
 * The organization's assistants and the plan's room for more. Counts come
 * from billing; the database still refuses a create beyond the limit.
 */
export function AssistantList({
  assistants,
  slots,
  planName,
  canCreate,
  canDelete = false,
  now,
}: {
  assistants: AssistantCard[] | null;
  slots: AssistantSlots;
  planName: string | null;
  canCreate: boolean;
  canDelete?: boolean;
  now: Date;
}) {
  // The limit counts every assistant; "aktif" is only what is live.
  const breakdown = assistants
    ? [
        [assistants.filter((card) => card.status === "live").length, "aktif"],
        [
          assistants.filter(
            (card) => card.status === "draft" || card.status === "none",
          ).length,
          "taslak",
        ],
        [
          assistants.filter((card) => card.status === "stopped").length,
          "durduruldu",
        ],
      ]
        .filter(([count]) => Number(count) > 0)
        .map(([count, label]) => `${number.format(Number(count))} ${label}`)
        .join(", ")
    : "";
  const remainingText =
    slots.remaining === null
      ? null
      : slots.remaining > 0
        ? `${number.format(slots.remaining)} temsilci daha ekleyebilirsiniz.`
        : null;
  return (
    <section
      aria-labelledby="assistants-title"
      className="border-line bg-paper min-w-0 rounded-[1.5rem] border p-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-body text-xs font-semibold tracking-wide uppercase">
            Temsilciler
            {assistants ? (
              <span className="tabular-nums">
                {" · "}
                {number.format(assistants.length)}
                {slots.limit !== null ? ` / ${number.format(slots.limit)}` : ""}
                {breakdown ? ` (${breakdown})` : ""}
              </span>
            ) : null}
          </p>
          <h1
            id="assistants-title"
            className="font-display mt-1 text-[1.5rem] leading-tight font-semibold tracking-tight sm:text-[1.75rem]"
          >
            Temsilcilerim
          </h1>
        </div>
        {slots.reached ? (
          <button
            type="button"
            disabled
            className="bg-mist text-body inline-flex min-h-10 cursor-not-allowed items-center gap-1.5 rounded-full px-4 text-sm font-semibold opacity-75"
          >
            <Plus aria-hidden="true" className="size-4" />
            Yeni temsilci
          </button>
        ) : remainingText ? (
          <p className="text-body text-sm">{remainingText}</p>
        ) : null}
      </div>
      {assistants ? (
        <ul className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {assistants.map((card) => (
            <AssistantTile
              key={card.siteId}
              card={card}
              now={now}
              canDelete={canDelete}
            />
          ))}
          {slots.reached ? (
            <LimitTile planName={planName} limit={slots.limit} />
          ) : canCreate ? (
            <li className="min-w-0">
              <CreateAgentDialog
                variant="tile"
                label="Yeni temsilci"
                detail="Başka bir site veya marka için ayrı bir temsilci kurun."
              />
            </li>
          ) : null}
        </ul>
      ) : (
        <p role="alert" className="text-body mt-5 text-sm">
          Temsilciler şu an yüklenemedi. Sayfayı yenileyin.
        </p>
      )}
    </section>
  );
}
