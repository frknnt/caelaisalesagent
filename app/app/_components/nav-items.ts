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
  /**
   * admin: owners and admins only. agency: users in an agency. inbox: roles
   * that may work the inbox (not viewers or editors).
   */
  audience?: "admin" | "agency" | "inbox";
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
    pages: [{ href: "/app/overview", label: "Genel bakış" }],
  },
  {
    label: "Temsilci",
    icon: Bot,
    pages: [
      { href: "/app/agent", label: "Rol ve davranış" },
      { href: "/app/appearance", label: "Görünüm" },
      { href: "/app/live-chat", label: "Canlı sohbet" },
      { href: "/app/memory", label: "Özetler ve hafıza" },
      { href: "/app/security", label: "Güvenlik filtreleri" },
      { href: "/app/knowledge", label: "Eğitim" },
      { href: "/app/flows", label: "Akışlar" },
      { href: "/app/conversions", label: "Formlar" },
      { href: "/app/improvements", label: "İyileştirmeler" },
      { href: "/app/experiments", label: "Deneyler" },
      { href: "/app/danger-zone", label: "Temsilciyi sil" },
    ],
  },
  {
    label: "Konuşmalar",
    icon: MessagesSquare,
    pages: [
      { href: "/app/inbox", label: "Gelen kutusu", audience: "inbox" },
      { href: "/app/conversations", label: "Sohbet kayıtları" },
      { href: "/app/leads", label: "Potansiyel müşteriler" },
    ],
  },
  {
    label: "Hesap",
    icon: UserRound,
    pages: [
      { href: "/app/billing", label: "Abonelik" },
      { href: "/app/plans", label: "Planlar" },
      { href: "/app/business", label: "İşletme türü" },
      { href: "/app/team", label: "Ekip" },
      { href: "/app/privacy", label: "Gizlilik", audience: "admin" },
    ],
  },
];

/** Every assistant page, in the same order as ChatLab's assistant menu. */
export const assistantMenu: NavPage[] = [
  { href: "/app/overview", label: "Genel bakış" },
  { href: "/app/agent", label: "Rol ve davranış" },
  { href: "/app/appearance", label: "Ayarlar" },
  { href: "/app/knowledge", label: "Eğitim" },
  { href: "/app/analytics", label: "Analiz" },
  { href: "/app/conversations", label: "Sohbet kayıtları" },
  { href: "/app/inbox", label: "Gelen kutusu", audience: "inbox" },
  { href: "/app/leads", label: "Potansiyel müşteriler" },
  { href: "/app/team", label: "Ekip" },
  { href: "/app/danger-zone", label: "Tehlikeli bölge" },
];

/** Working pages exposed below ChatLab's Ayarlar tab. */
export const assistantSettingsMenu: NavPage[] = [
  { href: "/app/appearance", label: "Görünüm" },
  { href: "/app/live-chat", label: "Canlı sohbet" },
  { href: "/app/flows", label: "Eylemler" },
  { href: "/app/conversions", label: "Formlar" },
  { href: "/app/memory", label: "Özetler ve hafıza" },
  { href: "/app/security", label: "Güvenlik filtreleri" },
];

export function isAssistantSettingsPath(pathname: string) {
  return assistantSettingsMenu.some((page) => isActive(pathname, page.href));
}

/** Nested settings pages count as Ayarlar in the assistant-level menu. */
export function activeAssistantPage(pathname: string) {
  if (isAssistantSettingsPath(pathname)) return assistantMenu[2];
  return assistantMenu.find((page) => isActive(pathname, page.href)) ?? null;
}

/** Panel pages reached from buttons and links rather than the menus. */
const linkedPages = [
  "/app",
  "/app/account",
  "/app/assistant",
  "/app/connections",
  "/app/deploy",
  "/app/onboarding",
  "/app/pilot",
  "/app/portfolio",
  "/app/revenue",
  "/app/search-widget",
  "/app/setup",
];

/** Whether a path belongs to a page of the panel (or one of its subpages). */
export function isPanelPage(pathname: string) {
  return [
    ...linkedPages,
    ...navSections.flatMap((section) => section.pages.map((page) => page.href)),
    ...assistantMenu.map((page) => page.href),
    ...assistantSettingsMenu.map((page) => page.href),
  ].some((href) => isActive(pathname, href));
}

export function isActive(pathname: string, href: string) {
  if (href === "/app") return pathname === "/app";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export type Viewer = {
  isAdmin: boolean;
  isAgency: boolean;
  /** The active role may work the inbox. */
  canInbox: boolean;
};

export function canSee(page: NavPage, viewer: Viewer) {
  return (
    !page.audience ||
    (page.audience === "admin" && viewer.isAdmin) ||
    (page.audience === "agency" && viewer.isAgency) ||
    (page.audience === "inbox" && viewer.canInbox)
  );
}

export function visiblePages(section: NavSection, viewer: Viewer) {
  return section.pages.filter((page) => canSee(page, viewer));
}

export function activeSection(pathname: string) {
  return navSections.find((section) =>
    section.pages.some((page) => isActive(pathname, page.href)),
  );
}
