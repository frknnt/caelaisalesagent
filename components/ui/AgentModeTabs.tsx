"use client";

import { ArrowRight, Check, UserCheck } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

import { agentModes } from "@/data/home-content";
import { cn } from "@/lib/cn";

/** Accessible tabs: arrow keys, Home and End move between agent modes. */
export function AgentModeTabs() {
  const [activeId, setActiveId] = useState("meeting-booker");
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const listRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const activeIndex = agentModes.findIndex((mode) => mode.id === activeId);

  // Mobile chip row scrolls sideways: keep the active chip in view without moving the page.
  useEffect(() => {
    const list = listRef.current;
    const tab = tabRefs.current.get(activeId);
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return;
    const left = tab.offsetLeft - list.offsetLeft;
    const right = left + tab.offsetWidth;
    if (left < list.scrollLeft) list.scrollLeft = left;
    else if (right > list.scrollLeft + list.clientWidth)
      list.scrollLeft = right - list.clientWidth;
  }, [activeId]);

  const focusMode = (index: number) => {
    const wrapped = (index + agentModes.length) % agentModes.length;
    const mode = agentModes[wrapped];
    if (!mode) return;
    setActiveId(mode.id);
    tabRefs.current.get(mode.id)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const moves: Record<string, number> = {
      ArrowRight: activeIndex + 1,
      ArrowDown: activeIndex + 1,
      ArrowLeft: activeIndex - 1,
      ArrowUp: activeIndex - 1,
      Home: 0,
      End: agentModes.length - 1,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    focusMode(next);
  };

  return (
    <div>
      <div
        ref={listRef}
        role="tablist"
        aria-label="Ajan modları"
        onKeyDown={onKeyDown}
        className="flex snap-x gap-2 overflow-x-auto pb-1 [scrollbar-width:none] lg:grid lg:grid-cols-5 lg:gap-x-6 lg:gap-y-2 lg:overflow-visible lg:pb-0 [&::-webkit-scrollbar]:hidden"
      >
        {agentModes.map((mode, index) => {
          const selected = mode.id === activeId;
          return (
            <button
              key={mode.id}
              ref={(node) => {
                if (node) tabRefs.current.set(mode.id, node);
                else tabRefs.current.delete(mode.id);
              }}
              type="button"
              role="tab"
              id={`${baseId}-${mode.id}-tab`}
              aria-selected={selected}
              aria-controls={`${baseId}-${mode.id}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveId(mode.id)}
              className={cn(
                "group flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-full border px-4 text-left transition-colors duration-300",
                "lg:min-h-24 lg:flex-col lg:items-stretch lg:justify-between lg:gap-0 lg:rounded-none lg:border-0 lg:border-t-2 lg:px-0 lg:pt-4 lg:pb-5",
                selected
                  ? "border-[#141517] bg-[#141517] text-white lg:bg-transparent lg:text-[#141517]"
                  : "border-[#d5d7db] text-[#3c3f46] hover:border-[#7b7f87] hover:text-[#141517] lg:text-[#7b7f87]",
              )}
            >
              <span
                className={cn(
                  "font-mono text-xs tracking-[0.08em]",
                  selected ? "text-white/60" : "text-[#7b7f87]",
                  "lg:text-[#7b7f87]",
                )}
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="block lg:mt-6">
                <span className="block text-[0.9375rem] leading-tight font-medium tracking-[-0.02em] whitespace-nowrap lg:text-lg lg:whitespace-normal">
                  {mode.name}
                </span>
                <span
                  className={cn(
                    "mt-1 hidden text-[0.9375rem] lg:block",
                    selected ? "text-body" : "text-[#9a9ea6]",
                  )}
                >
                  {mode.tagline}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {agentModes.map((mode) => (
        <div
          key={mode.id}
          role="tabpanel"
          id={`${baseId}-${mode.id}-panel`}
          aria-labelledby={`${baseId}-${mode.id}-tab`}
          hidden={mode.id !== activeId}
          tabIndex={0}
          className="mt-8 sm:mt-10"
        >
          <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr_0.9fr] lg:gap-12">
            <div>
              <p className="text-2xl font-medium tracking-[-0.03em]">
                {mode.name}
              </p>
              <p className="text-body mt-2">{mode.summary}</p>
            </div>
            <div>
              <p className="font-mono text-xs tracking-[0.08em] text-[#3c3f46] uppercase">
                Neleri üstlenir
              </p>
              <ul className="mt-3 space-y-2.5">
                {mode.handles.map((item) => (
                  <li key={item} className="flex gap-2.5 leading-snug">
                    <Check
                      aria-hidden="true"
                      className="mt-0.5 size-5 shrink-0 text-[#141517]"
                    />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-[1.25rem] bg-[#141517] p-6 text-white">
              <p className="flex items-center gap-2 font-mono text-xs tracking-[0.08em] text-white/70 uppercase">
                <UserCheck className="size-5" aria-hidden="true" />
                Devrettiği an
              </p>
              <p className="mt-4 text-lg leading-snug">{mode.handsOver}</p>
              <p className="mt-6 flex items-center gap-1.5 text-[0.9375rem] text-white/70">
                Tüm bağlamıyla bir insana
                <ArrowRight className="size-4" aria-hidden="true" />
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
