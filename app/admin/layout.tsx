import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { LogoMark } from "@/components/brand/Logo";
import { logout } from "@/lib/auth/actions";
import { requirePlatformStaff } from "@/lib/platform/guard";
import { platformRoleLabels, visibleSections } from "@/lib/platform/roles";

import { AdminNav } from "./_components/AdminNav";

export const metadata: Metadata = {
  title: { default: "Cael Yönetim", template: "%s · Cael Yönetim" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/admin"
      aria-label="Cael Yönetim, genel bakış"
      className="focus-ring flex min-h-11 items-center gap-2.5 rounded-xl"
    >
      <LogoMark tone="dark" className={compact ? "size-9" : "size-10"} />
      <span className="leading-tight">
        <span className="font-display block text-lg font-semibold tracking-tight text-white">
          Cael
        </span>
        <span className="block text-xs text-white/60">Yönetim paneli</span>
      </span>
    </Link>
  );
}

function LogoutButton({ label = true }: { label?: boolean }) {
  return (
    <form action={logout}>
      <button
        type="submit"
        aria-label={label ? undefined : "Çıkış yap"}
        className="focus-ring inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-3 text-sm text-white/75 hover:bg-white/10 hover:text-white"
      >
        <LogOut aria-hidden="true" className="size-4" />
        {label ? "Çıkış yap" : null}
      </button>
    </form>
  );
}

/**
 * Separate shell for Cael staff. It never reuses the customer shell or
 * customer roles; non-staff get a 404 before anything renders. It follows the
 * customer panel's look: dark menu, white working frame.
 */
export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const context = await requirePlatformStaff();
  const items = context.mfa
    ? visibleSections(context.role).map(({ key, href, label }) => ({
        key,
        href,
        label,
      }))
    : [];
  const roleLabel = platformRoleLabels[context.role];
  const initial = (context.email ?? "C")[0]?.toLocaleUpperCase("tr") ?? "C";
  return (
    <div
      data-app-shell
      data-admin-shell
      className="min-h-dvh bg-mist p-2.5 sm:p-3 lg:flex lg:items-start lg:gap-3"
    >
      <aside className="sticky top-3 hidden min-h-[calc(100dvh-1.5rem)] w-[15.5rem] shrink-0 flex-col rounded-[1.75rem] bg-night p-4 lg:flex">
        <div className="px-1">
          <Brand />
        </div>
        <p className="mt-6 mb-2 px-3 text-xs font-medium text-white/45">Menü</p>
        {items.length ? (
          <AdminNav items={items} />
        ) : (
          <p className="px-3 text-sm text-white/60">
            Menü, iki adımlı doğrulamadan sonra açılır.
          </p>
        )}
        <div className="mt-auto rounded-2xl bg-white/[0.06] p-3">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center rounded-full bg-cael-soft text-sm font-semibold text-cael-ink"
            >
              {initial}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-white">
                {context.email ?? "Cael personeli"}
              </p>
              <p className="text-xs text-white/60">{roleLabel}</p>
            </div>
          </div>
          <div className="mt-2 border-t border-white/10 pt-2">
            <LogoutButton />
          </div>
        </div>
      </aside>

      <div className="mb-2.5 rounded-[1.5rem] bg-night p-3 lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <Brand compact />
          <div className="flex items-center gap-1">
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white">
              {roleLabel}
            </span>
            <LogoutButton label={false} />
          </div>
        </div>
        {items.length ? (
          <div className="mt-3">
            <AdminNav items={items} variant="bar" />
          </div>
        ) : null}
      </div>

      <div className="min-w-0 flex-1 rounded-[1.75rem] border border-line bg-paper shadow-card lg:min-h-[calc(100dvh-1.5rem)]">
        <div
          data-admin-content
          className="mx-auto max-w-[76rem] px-5 py-7 sm:px-8 sm:py-9 lg:px-10"
        >
          {children}
        </div>
      </div>
    </div>
  );
}
