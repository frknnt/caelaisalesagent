"use client";

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { cn } from "@/lib/cn";

import { addConversationTag, removeConversationTag } from "../actions";

const PRESET_TAGS = [
  { label: "Chatbot yanıtı bilemedi", tone: "amber" },
  { label: "Müşteri temsilcisi istedi", tone: "neutral" },
  { label: "Memnun kalmayan müşteri", tone: "neutral" },
  { label: "Şikayet veya sipariş sorunu", tone: "neutral" },
  { label: "Spam veya kötüye kullanım", tone: "rose" },
  { label: "Olumsuz değerlendirme", tone: "neutral" },
  { label: "Başarıyla tamamlandı", tone: "cael" },
  { label: "Teklif bekliyor", tone: "neutral" },
] as const;

const toneClasses: Record<string, string> = {
  amber: "bg-amber-soft text-amber-ink",
  rose: "bg-rose-soft text-rose-ink",
  cael: "bg-cael-soft text-cael-ink",
  neutral: "bg-mist text-ink",
};

const dotClasses: Record<string, string> = {
  amber: "bg-amber-ink",
  rose: "bg-rose-ink",
  cael: "bg-cael",
  neutral: "bg-body/60",
};

function tagTone(label: string) {
  return (
    PRESET_TAGS.find(
      (item) =>
        item.label.toLocaleLowerCase("tr-TR") ===
        label.toLocaleLowerCase("tr-TR"),
    )?.tone ?? "neutral"
  );
}

export function ConversationTags({
  conversationId,
  initialTags,
}: {
  conversationId: string;
  initialTags: string[];
}) {
  const router = useRouter();
  const [tags, setTags] = useState<string[]>(initialTags);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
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

  const normalizedQuery = query.trim().replace(/\s+/g, " ");
  const availablePresets = PRESET_TAGS.filter((item) => {
    const alreadyAdded = tags.some(
      (t) =>
        t.toLocaleLowerCase("tr-TR") === item.label.toLocaleLowerCase("tr-TR"),
    );
    if (alreadyAdded) return false;
    if (!normalizedQuery) return true;
    return item.label
      .toLocaleLowerCase("tr-TR")
      .includes(normalizedQuery.toLocaleLowerCase("tr-TR"));
  });

  const canCreateCustom =
    normalizedQuery.length > 0 &&
    normalizedQuery.length <= 40 &&
    !tags.some(
      (t) =>
        t.toLocaleLowerCase("tr-TR") ===
        normalizedQuery.toLocaleLowerCase("tr-TR"),
    ) &&
    !PRESET_TAGS.some(
      (p) =>
        p.label.toLocaleLowerCase("tr-TR") ===
        normalizedQuery.toLocaleLowerCase("tr-TR"),
    );

  const handleAdd = (label: string) => {
    setError(null);
    startTransition(async () => {
      const result = await addConversationTag(conversationId, label);
      if (!result.ok) {
        setError(result.error ?? "Etiket eklenemedi.");
        return;
      }
      setTags(result.tags ?? [...tags, label]);
      setQuery("");
      setOpen(false);
      router.refresh();
    });
  };

  const handleRemove = (label: string) => {
    setError(null);
    startTransition(async () => {
      const result = await removeConversationTag(conversationId, label);
      if (!result.ok) {
        setError(result.error ?? "Etiket kaldırılamadı.");
        return;
      }
      setTags(result.tags ?? tags.filter((item) => item !== label));
      router.refresh();
    });
  };

  return (
    <div ref={rootRef} className="relative flex flex-wrap items-center gap-1.5">
      {tags.map((tag) => {
        const tone = tagTone(tag);
        return (
          <span
            key={tag}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium",
              toneClasses[tone],
            )}
          >
            <span
              aria-hidden="true"
              className={cn("size-1.5 rounded-full", dotClasses[tone])}
            />
            <span>{tag}</span>
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleRemove(tag)}
              aria-label={`${tag} etiketini kaldır`}
              className="focus-ring ml-0.5 rounded p-0.5 opacity-65 transition hover:opacity-100"
            >
              <X aria-hidden="true" className="size-3" />
            </button>
          </span>
        );
      })}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="border-line bg-paper text-body hover:border-edge hover:text-ink focus-ring inline-flex items-center gap-1 rounded-lg border border-dashed px-2.5 py-1 text-xs font-medium transition-colors"
      >
        <Plus aria-hidden="true" className="size-3.5" />
        Etiket ekle
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Etiket ekle"
          className="border-line bg-paper shadow-float absolute top-[calc(100%+0.4rem)] left-0 z-30 w-72 rounded-2xl border p-2.5"
        >
          <input
            ref={inputRef}
            type="text"
            value={query}
            maxLength={40}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && normalizedQuery) {
                event.preventDefault();
                if (availablePresets[0]) {
                  handleAdd(availablePresets[0].label);
                } else if (canCreateCustom) {
                  handleAdd(normalizedQuery);
                }
              }
            }}
            placeholder="Etiket bulun veya oluşturun"
            className="border-line bg-paper focus-ring w-full rounded-xl border px-3 py-2 text-xs"
          />

          <ul className="mt-2 max-h-56 space-y-0.5 overflow-y-auto [scrollbar-width:thin]">
            {availablePresets.map((item) => (
              <li key={item.label}>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleAdd(item.label)}
                  className="hover:bg-mist focus-ring flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        dotClasses[item.tone],
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                </button>
              </li>
            ))}

            {canCreateCustom ? (
              <li>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleAdd(normalizedQuery)}
                  className="bg-cael-soft text-cael-ink focus-ring flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition-colors hover:brightness-95"
                >
                  <Plus aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="truncate">
                    “{normalizedQuery}” etiketini oluştur
                  </span>
                </button>
              </li>
            ) : null}

            {!availablePresets.length && !canCreateCustom ? (
              <li className="text-body px-2.5 py-3 text-center text-xs">
                Eklenebilecek başka etiket yok.
              </li>
            ) : null}
          </ul>

          {error ? (
            <p role="alert" className="text-rose-ink mt-2 px-1 text-xs">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
