import {
  Bot,
  LayoutGrid,
  MessagesSquare,
  UserRound,
  type LucideIcon,
} from "lucide-react";

export type NavPage = {
  href: string;
  label: string;
  /** admin: owners and admins only. agency: users in an agency. */
  audience?: "admin" | "agency";
};

/** One rail icon; its pages show as tabs in the top bar. */
export type NavSection = {
  label: string;
  icon: LucideIcon;
  pages: NavPage[];
};

export const navSections: NavSection[] = [
  {
    label: "Genel bakış",
    icon: LayoutGrid,
    pages: [
      { href: "/app", label: "Özet" },
      { href: "/app/analytics", label: "Analiz" },
      { href: "/app/revenue", label: "Gelir" },
      { href: "/app/portfolio", label: "Portföy", audience: "agency" },
    ],
  },
  {
    label: "Temsilci",
    icon: Bot,
    pages: [
      { href: "/app/assistant", label: "Genel bakış" },
      { href: "/app/agent", label: "Ayarlar" },
      { href: "/app/appearance", label: "Görünüm" },
      { href: "/app/knowledge", label: "Bilgi" },
      { href: "/app/flows", label: "Akışlar" },
      { href: "/app/conversions", label: "Formlar" },
      { href: "/app/improvements", label: "İyileştirmeler" },
      { href: "/app/experiments", label: "Deneyler" },
    ],
  },
  {
    label: "Konuşmalar",
    icon: MessagesSquare,
    pages: [
      { href: "/app/inbox", label: "Gelen kutusu" },
      { href: "/app/conversations", label: "Sohbet kayıtları" },
      { href: "/app/leads", label: "Potansiyel müşteriler" },
    ],
  },
  {
    label: "Hesap",
    icon: UserRound,
    pages: [
      { href: "/app/billing", label: "Plan ve kullanım" },
      { href: "/app/plans", label: "Planlar" },
      { href: "/app/onboarding", label: "Kurulum" },
      { href: "/app/business", label: "İşletme türü" },
      { href: "/app/privacy", label: "Gizlilik", audience: "admin" },
    ],
  },
];

export function isActive(pathname: string, href: string) {
  if (href === "/app") return pathname === "/app";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export type Viewer = { isAdmin: boolean; isAgency: boolean };

export function visiblePages(section: NavSection, viewer: Viewer) {
  return section.pages.filter(
    (page) =>
      !page.audience ||
      (page.audience === "admin" && viewer.isAdmin) ||
      (page.audience === "agency" && viewer.isAgency),
  );
}

export function activeSection(pathname: string) {
  return navSections.find((section) =>
    section.pages.some((page) => isActive(pathname, page.href)),
  );
}
