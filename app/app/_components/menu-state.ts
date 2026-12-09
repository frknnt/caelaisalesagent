"use client";

import { usePathname } from "next/navigation";
import {
  type RefObject,
  useCallback,
  useEffect,
  useSyncExternalStore,
} from "react";

/**
 * One open menu for the whole panel shell: the rail flyouts, the assistant
 * menu, the workspace switcher and the account menu share this id, so opening
 * one closes the others.
 *
 * Shell layers: page content stays below z-30, the desktop rail is z-30 so its
 * flyouts cover the page, popovers are z-40, and modal dialogs use the browser
 * top layer (showModal) above all of them.
 */
let activeMenu: string | null = null;
const listeners = new Set<() => void>();

function setActiveMenu(next: string | null) {
  if (activeMenu === next) return;
  activeMenu = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useShellMenu(id: string) {
  const open = useSyncExternalStore(
    subscribe,
    () => activeMenu === id,
    () => false,
  );
  const pathname = usePathname();

  const close = useCallback(() => {
    if (activeMenu === id) setActiveMenu(null);
  }, [id]);
  const show = useCallback(() => setActiveMenu(id), [id]);

  // A page change always closes the menu that led there.
  useEffect(() => {
    close();
    return close;
  }, [pathname, close]);

  return { open, show, close, toggle: open ? close : show };
}

/** Outside pointer presses and Escape close an open menu. */
export function useDismiss(
  open: boolean,
  root: RefObject<HTMLElement | null>,
  close: () => void,
  onEscape?: () => void,
) {
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      close();
      onEscape?.();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, root, close, onEscape]);
}
