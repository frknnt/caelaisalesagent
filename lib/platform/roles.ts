export const platformRoles = [
  "platform_admin",
  "platform_support",
  "platform_billing",
] as const;
export type PlatformRole = (typeof platformRoles)[number];

export const platformRoleLabels: Record<PlatformRole, string> = {
  platform_admin: "Yönetici",
  platform_support: "Destek",
  platform_billing: "Faturalama",
};

/** Panel sections. The database enforces the same split in every RPC. */
export const platformSections = {
  overview: {
    href: "/admin",
    label: "Genel bakış",
    roles: ["platform_admin", "platform_support", "platform_billing"],
  },
  customers: {
    href: "/admin/customers",
    label: "Müşteriler",
    roles: ["platform_admin", "platform_support", "platform_billing"],
  },
  plans: {
    href: "/admin/plans",
    label: "Planlar ve fiyatlar",
    roles: ["platform_admin", "platform_billing"],
  },
  addons: {
    href: "/admin/addons",
    label: "Ek paketler",
    roles: ["platform_admin", "platform_billing"],
  },
  pilot: {
    href: "/admin/pilot",
    label: "Pilot programı",
    roles: ["platform_admin", "platform_support"],
  },
  marketplace: {
    href: "/admin/marketplace",
    label: "Şablon onayı",
    roles: ["platform_admin"],
  },
  releaseGate: {
    href: "/admin/release-gate",
    label: "Yayın kapısı",
    roles: ["platform_admin", "platform_support"],
  },
  support: {
    href: "/admin/support",
    label: "Destek erişimi",
    roles: ["platform_admin", "platform_support"],
  },
  actions: {
    href: "/admin/log",
    label: "İşlem kaydı",
    roles: ["platform_admin", "platform_support", "platform_billing"],
  },
  staff: {
    href: "/admin/staff",
    label: "Personel",
    roles: ["platform_admin"],
  },
} as const satisfies Record<
  string,
  { href: string; label: string; roles: readonly PlatformRole[] }
>;
export type PlatformSection = keyof typeof platformSections;

/** Limit and plan changes. Matches the database RPC role lists. */
export const billingWriters: readonly PlatformRole[] = [
  "platform_admin",
  "platform_billing",
];

export function isPlatformRole(value: unknown): value is PlatformRole {
  return (
    typeof value === "string" &&
    (platformRoles as readonly string[]).includes(value)
  );
}

export function canOpenSection(role: PlatformRole, section: PlatformSection) {
  return (platformSections[section].roles as readonly string[]).includes(role);
}

export function visibleSections(role: PlatformRole) {
  return (Object.keys(platformSections) as PlatformSection[])
    .filter((section) => canOpenSection(role, section))
    .map((section) => ({ key: section, ...platformSections[section] }));
}
