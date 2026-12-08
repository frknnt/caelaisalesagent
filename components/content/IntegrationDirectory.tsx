"use client";

import { useState } from "react";

import {
  integrationCategories,
  integrations,
  integrationStatusNotes,
} from "@/data/integrations";
import { cn } from "@/lib/cn";
import type { IntegrationCategory, IntegrationStatus } from "@/types/content";

import { IntegrationGlyph } from "./IntegrationGlyph";

type Filter = IntegrationCategory | "All";

const filters: Filter[] = ["All", ...integrationCategories];

const filterLabel: Record<Filter, string> = {
  All: "Tümü",
  CRM: "CRM",
  Messaging: "Mesajlaşma",
  Email: "E-posta",
  Calendar: "Takvim",
  Commerce: "E-ticaret",
  Support: "Destek",
};

const statusLabel: Record<IntegrationStatus, string> = {
  "In development": "Geliştiriliyor",
  Planned: "Planlandı",
  Considering: "Değerlendiriliyor",
};

const statusDot: Record<IntegrationStatus, string> = {
  "In development": "bg-[#141517]",
  Planned: "bg-[#9a9ea6]",
  Considering: "border border-[#9a9ea6]",
};

function StatusMark({ status }: { status: IntegrationStatus }) {
  return (
    <span className="flex items-center gap-2 font-mono text-xs tracking-[0.08em] text-[#3c3f46] uppercase">
      <span
        aria-hidden="true"
        className={cn("size-2 shrink-0 rounded-full", statusDot[status])}
      />
      {statusLabel[status]}
    </span>
  );
}

export function IntegrationDirectory() {
  const [filter, setFilter] = useState<Filter>("All");
  const visible = integrations.filter(
    (item) => filter === "All" || item.category === filter,
  );

  return (
    <div>
      <div
        role="group"
        aria-label="Entegrasyonları kategoriye göre filtrele"
        className="flex flex-wrap gap-x-7 gap-y-1"
      >
        {filters.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={filter === item}
            onClick={() => setFilter(item)}
            className={cn(
              "min-h-12 border-b-2 text-lg font-medium transition-colors duration-200",
              filter === item
                ? "border-[#141517] text-[#141517]"
                : "border-transparent text-[#9a9ea6] hover:text-[#141517]",
            )}
          >
            {filterLabel[item]}
          </button>
        ))}
      </div>
      <p
        role="status"
        className="mt-6 font-mono text-xs tracking-[0.08em] text-[#7b7f87] uppercase"
      >
        {integrations.length} entegrasyondan {visible.length} tanesi
        gösteriliyor
      </p>
      <ul className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
        {visible.map((item) => (
          <li
            key={item.name}
            className="flex flex-col border-t border-[#d5d7db] pt-6"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-[#141517] text-white">
                <IntegrationGlyph category={item.category} className="size-5" />
              </span>
              <StatusMark status={item.status} />
            </div>
            <h3 className="mt-8 text-xl font-medium tracking-[-0.02em]">
              {item.name}
            </h3>
            <p className="text-body mt-2 leading-relaxed">{item.description}</p>
          </li>
        ))}
      </ul>
      <dl className="mt-14 grid gap-x-8 gap-y-4 border-t border-[#d5d7db] pt-6 lg:grid-cols-3">
        {(
          Object.entries(integrationStatusNotes) as [
            IntegrationStatus,
            string,
          ][]
        )
          .filter(([status]) =>
            integrations.some((item) => item.status === status),
          )
          .map(([status, note]) => (
            <div key={status}>
              <dt>
                <StatusMark status={status} />
              </dt>
              <dd className="text-body mt-2 text-[0.9375rem]">{note}</dd>
            </div>
          ))}
      </dl>
    </div>
  );
}
