"use client";

import { type ReactNode, useCallback, useId, useRef } from "react";

import { cn } from "@/lib/cn";

import { useDismiss, useShellMenu } from "./menu-state";

/**
 * A click-to-open panel for the shell bar. Outside presses, Escape, a page
 * change, choosing a link or submit button, or opening another shell menu
 * close it; Escape and item choice return focus to the trigger.
 */
export function ShellPopover({
  id,
  label,
  trigger,
  children,
  className,
  triggerClassName,
  panelClassName,
}: {
  id: string;
  label: string;
  trigger: ReactNode;
  children: ReactNode;
  /** Add a named group (e.g. `group/menu`) to style the trigger by `data-open`. */
  className?: string;
  triggerClassName?: string;
  panelClassName?: string;
}) {
  const { open, toggle, close } = useShellMenu(id);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const refocus = useCallback(() => button.current?.focus(), []);
  useDismiss(open, root, close, refocus);

  return (
    <div
      ref={root}
      data-open={open ? "" : undefined}
      className={cn("relative", className)}
    >
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={toggle}
        className={triggerClassName}
      >
        {trigger}
      </button>
      <div
        id={panelId}
        hidden={!open}
        onClick={(event) => {
          const chosen = (event.target as HTMLElement).closest(
            "a[href], button[type=submit]",
          );
          if (!chosen) return;
          close();
          refocus();
        }}
        className={cn(
          "border-line bg-paper shadow-float text-ink absolute z-40 w-64 rounded-2xl border p-2",
          panelClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}
