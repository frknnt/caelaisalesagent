"use client";

import { CalendarDays, Search, Tag, User } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";

const noSubscribe = () => () => {};

const field =
  "focus-ring border-line min-h-11 w-full min-w-0 rounded-lg border bg-white px-3 text-sm";

function Row({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[1.25rem_minmax(0,1fr)] items-center gap-3">
      <span aria-hidden="true" className="text-body">
        {icon}
      </span>
      {children}
    </div>
  );
}

/**
 * The chat log filters. Every change reloads the list, so there is no apply
 * button; the search box sends on Enter.
 */
export function LogFilters({
  siteId,
  from,
  to,
  q,
  tag,
  assignee,
  tags,
  members,
}: {
  siteId: string;
  from: string;
  to: string;
  q: string;
  tag: string;
  assignee: string;
  tags: Array<{ key: string; label: string }>;
  members: Array<{ id: string; name: string }>;
}) {
  // Marks the moment changes start sending the form.
  const ready = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
  return (
    <form
      method="get"
      className="grid gap-3"
      aria-label="Sohbet filtreleri"
      data-ready={ready ? "true" : undefined}
      onSubmit={(event) => {
        // Empty fields stay out of the address.
        for (const element of Array.from(event.currentTarget.elements))
          if (
            (element instanceof HTMLInputElement ||
              element instanceof HTMLSelectElement) &&
            element.name &&
            element.value === ""
          )
            element.disabled = true;
      }}
      onChange={(event) => {
        // Typing in the search box waits for Enter.
        if ((event.target as HTMLElement).getAttribute("type") !== "search")
          event.currentTarget.requestSubmit();
      }}
    >
      <input type="hidden" name="site" value={siteId} />
      <Row icon={<CalendarDays className="size-5" />}>
        <fieldset className="border-line flex min-w-0 items-center gap-2 rounded-lg border bg-white px-2">
          <legend className="sr-only">Tarih aralığı</legend>
          <input
            type="date"
            name="from"
            aria-label="Başlangıç tarihi"
            defaultValue={from}
            max={to}
            className="focus-ring min-h-11 min-w-0 flex-1 bg-transparent text-center text-sm"
          />
          <span aria-hidden="true">–</span>
          <input
            type="date"
            name="to"
            aria-label="Bitiş tarihi"
            defaultValue={to}
            min={from}
            className="focus-ring min-h-11 min-w-0 flex-1 bg-transparent text-center text-sm"
          />
        </fieldset>
      </Row>
      <Row icon={<Search className="size-5" />}>
        <input
          type="search"
          name="q"
          maxLength={100}
          defaultValue={q}
          placeholder="Mesajları ara"
          aria-label="Mesajları ara"
          className={field}
        />
      </Row>
      <Row icon={<Tag className="size-5" />}>
        <select
          name="tag"
          defaultValue={tag}
          aria-label="Etiket"
          className={field}
        >
          <option value="">Tüm etiketler</option>
          {tags.map((item) => (
            <option key={item.key} value={item.key}>
              {item.label}
            </option>
          ))}
        </select>
      </Row>
      <Row icon={<User className="size-5" />}>
        <select
          name="assignee"
          defaultValue={assignee}
          aria-label="Atanan kişi"
          className={field}
        >
          <option value="">Tüm atananlar</option>
          <option value="unassigned">Atanmamış</option>
          {members.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name}
            </option>
          ))}
        </select>
      </Row>
      {/* Lets Enter in the search box send the form. */}
      <button type="submit" hidden>
        Ara
      </button>
    </form>
  );
}
