import type { NavItem } from "@/types/site";

export const primaryNavigation: NavItem[] = [
  { label: "Ana Sayfa", href: "/" },
  { label: "Özellikler", href: "/features" },
  { label: "Fiyatlar", href: "/pricing" },
  { label: "Entegrasyonlar", href: "/integrations" },
  { label: "Kaynaklar", href: "/resources" },
  { label: "Blog", href: "/blog" },
];

export const routes = {
  startFree: "/start-free",
  bookDemo: "/contact?topic=demo",
  signIn: "/login",
  documentation: "/resources/documentation",
} as const;

/** Exact match for home, prefix match for everything else. */
export function isActiveRoute(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
