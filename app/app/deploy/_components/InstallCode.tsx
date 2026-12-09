"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/cn";
import type { InstallGuide } from "@/lib/workspace/assistant-setup";

/** The embed line with a copy button and the per-platform steps. */
export function InstallCode({
  snippet,
  guides,
}: {
  snippet: string;
  guides: InstallGuide[];
}) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const [guide, setGuide] = useState(guides[0]?.key ?? "");
  const active = guides.find((item) => item.key === guide) ?? guides[0];
  return (
    <div className="mt-4 space-y-4">
      <pre
        tabIndex={0}
        aria-label="Kurulum kodu"
        className="bg-night overflow-x-auto rounded-2xl p-4 text-[0.8125rem] leading-relaxed text-white"
      >
        <code>{snippet}</code>
      </pre>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(snippet);
              setCopied(true);
              setFailed(false);
            } catch {
              setFailed(true);
            }
          }}
          className="focus-ring bg-night inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-medium text-white"
        >
          {copied ? (
            <Check aria-hidden="true" className="size-4" />
          ) : (
            <Copy aria-hidden="true" className="size-4" />
          )}
          {copied ? "Kopyalandı" : "Kodu kopyala"}
        </button>
        <p role="status" className="text-body text-sm">
          {failed ? "Kopyalanamadı; kodu seçip elle kopyalayın." : ""}
        </p>
      </div>
      <div>
        <p className="text-sm font-semibold" id="guide-label">
          Nereye ekleyeceksiniz?
        </p>
        <div
          role="group"
          aria-labelledby="guide-label"
          className="mt-2 flex flex-wrap gap-2"
        >
          {guides.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={item.key === active?.key}
              onClick={() => setGuide(item.key)}
              className={cn(
                "focus-ring min-h-10 rounded-full border px-4 text-sm font-medium",
                item.key === active?.key
                  ? "bg-night border-transparent text-white"
                  : "border-line hover:border-edge",
              )}
            >
              {item.name}
            </button>
          ))}
        </div>
        {active ? (
          <ol className="text-body mt-4 list-decimal space-y-1 pl-5 text-sm">
            {active.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        ) : null}
      </div>
    </div>
  );
}
