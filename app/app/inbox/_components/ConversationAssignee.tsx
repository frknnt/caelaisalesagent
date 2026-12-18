"use client";

import { ArrowUpRight, Check, ChevronDown, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { cn } from "@/lib/cn";

import { assignConversationMember } from "../actions";

export type AssignableMember = {
  userId: string;
  name: string;
  role: string;
  isCurrentUser: boolean;
};

export type SeatQuotaInfo = {
  used: number;
  limit: number | null;
};

const ROLE_LABELS: Record<string, string> = {
  owner: "Sahip",
  admin: "Yönetici",
  sales: "Satış",
};

function memberInitials(value: string) {
  const parts = value
    .trim()
    .split(/[\s@._-]+/)
    .filter(Boolean);
  const letters = parts
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("tr"))
    .join("");
  return letters || "T";
}

export function ConversationAssignee({
  conversationId,
  initialAssignedTo,
  initialAssignedName,
  disabled = false,
  members,
  seatQuota,
}: {
  conversationId: string;
  initialAssignedTo: string | null;
  initialAssignedName: string | null;
  disabled?: boolean;
  members: AssignableMember[];
  seatQuota?: SeatQuotaInfo | null;
}) {
  const router = useRouter();
  const [assignedTo, setAssignedTo] = useState<string | null>(
    initialAssignedTo,
  );
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const currentMember = assignedTo
    ? members.find((member) => member.userId === assignedTo)
    : null;
  const currentLabel = assignedTo
    ? (currentMember?.name ?? initialAssignedName ?? "Atandı")
    : "Atanmamış";

  const normalizedQuery = query.trim().toLocaleLowerCase("tr-TR");
  const filteredMembers = normalizedQuery
    ? members.filter((member) =>
        member.name.toLocaleLowerCase("tr-TR").includes(normalizedQuery),
      )
    : members;

  const seatsFull =
    seatQuota && seatQuota.limit !== null && seatQuota.used >= seatQuota.limit;

  const handleSelect = (nextUserId: string | null) => {
    if (nextUserId === assignedTo) {
      setOpen(false);
      return;
    }
    const previous = assignedTo;
    setError(null);
    setAssignedTo(nextUserId);
    setOpen(false);
    setQuery("");
    startTransition(async () => {
      const result = await assignConversationMember(conversationId, nextUserId);
      if (!result.ok) {
        setAssignedTo(previous);
        setError(result.error ?? "Atama güncellenemedi.");
        return;
      }
      router.refresh();
    });
  };

  if (disabled) {
    return (
      <span className="border-line bg-mist/60 text-body inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium">
        <UserRound aria-hidden="true" className="size-3.5" />
        <span>{currentLabel}</span>
      </span>
    );
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={isPending}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Atanan kişi: ${currentLabel}`}
        className="border-line bg-paper hover:border-edge focus-ring inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors"
      >
        {assignedTo ? (
          <span
            aria-hidden="true"
            className="bg-cael-soft text-cael-ink grid size-4 place-items-center rounded-full text-[0.5625rem] font-semibold"
          >
            {memberInitials(currentLabel)}
          </span>
        ) : (
          <UserRound aria-hidden="true" className="text-body size-3.5" />
        )}
        <span className="max-w-36 truncate">{currentLabel}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "text-body size-3 transition-transform",
            open && "rotate-180",
          )}
        />
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label="Temsilci ata"
          className="border-line bg-paper shadow-float absolute top-[calc(100%+0.4rem)] left-0 z-30 w-72 rounded-2xl border p-2"
        >
          <div className="flex items-center justify-between px-2 py-1 text-[0.6875rem]">
            <span className="text-body font-semibold uppercase">
              Ekip üyeleri
            </span>
            {seatQuota ? (
              <span className="text-body tabular-nums">
                {seatQuota.limit === null
                  ? `${seatQuota.used} aktif üye`
                  : `${seatQuota.used} / ${seatQuota.limit} koltuk`}
              </span>
            ) : null}
          </div>

          {members.length > 4 ? (
            <div className="px-1 pt-1 pb-1.5">
              <input
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Ekip üyesi ara..."
                className="border-line bg-paper focus-ring w-full rounded-xl border px-2.5 py-1.5 text-xs"
              />
            </div>
          ) : null}

          <div className="mt-0.5 max-h-56 space-y-0.5 overflow-y-auto [scrollbar-width:thin]">
            {!normalizedQuery ? (
              <button
                type="button"
                role="option"
                aria-selected={assignedTo === null}
                onClick={() => handleSelect(null)}
                className={cn(
                  "focus-ring flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors",
                  assignedTo === null
                    ? "bg-mist font-semibold"
                    : "hover:bg-mist/60",
                )}
              >
                <span className="flex items-center gap-2">
                  <span className="bg-mist text-body grid size-6 shrink-0 place-items-center rounded-full">
                    <UserRound aria-hidden="true" className="size-3.5" />
                  </span>
                  <span>Atanmamış</span>
                </span>
                {assignedTo === null ? (
                  <Check
                    aria-hidden="true"
                    className="text-ink size-3.5 shrink-0"
                  />
                ) : null}
              </button>
            ) : null}

            {filteredMembers.map((member) => {
              const selected = assignedTo === member.userId;
              return (
                <button
                  key={member.userId}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => handleSelect(member.userId)}
                  className={cn(
                    "focus-ring flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors",
                    selected ? "bg-mist font-semibold" : "hover:bg-mist/60",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="bg-cael-soft text-cael-ink grid size-6 shrink-0 place-items-center rounded-full text-[0.625rem] font-semibold">
                      {memberInitials(member.name)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate">
                        {member.name}
                        {member.isCurrentUser ? (
                          <span className="text-body ml-1 font-normal">
                            (Siz)
                          </span>
                        ) : null}
                      </span>
                      <span className="text-body block text-[0.6875rem] font-normal">
                        {ROLE_LABELS[member.role] ?? member.role}
                      </span>
                    </span>
                  </span>
                  {selected ? (
                    <Check
                      aria-hidden="true"
                      className="text-ink size-3.5 shrink-0"
                    />
                  ) : null}
                </button>
              );
            })}

            {normalizedQuery && filteredMembers.length === 0 ? (
              <p className="text-body px-2.5 py-3 text-center text-xs">
                Eşleşen ekip üyesi yok.
              </p>
            ) : null}
          </div>

          <div className="border-line mt-1.5 border-t pt-1.5">
            {seatsFull ? (
              <Link
                href="/app/billing"
                onClick={() => setOpen(false)}
                className="text-body hover:text-ink focus-ring flex items-center justify-between rounded-xl px-2.5 py-1.5 text-[0.6875rem] font-medium transition-colors hover:bg-mist/60"
              >
                <span>Paket kişi sınırı doldu · Planı yükselt</span>
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-3.5 shrink-0"
                />
              </Link>
            ) : (
              <Link
                href="/app/team"
                onClick={() => setOpen(false)}
                className="text-body hover:text-ink focus-ring flex items-center justify-between rounded-xl px-2.5 py-1.5 text-[0.6875rem] font-medium transition-colors hover:bg-mist/60"
              >
                <span>Ekip üyelerini yönet</span>
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-3.5 shrink-0"
                />
              </Link>
            )}
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-rose-ink mt-1 text-[0.6875rem]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
