import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import type { ReactNode } from "react";

import { logout } from "@/lib/auth/actions";
import { requirePlatformStaff } from "@/lib/platform/guard";
import { platformRoleLabels, visibleSections } from "@/lib/platform/roles";

import { AdminNav } from "./_components/AdminNav";

export const metadata: Metadata = {
  title: { default: "Cael Yönetim", template: "%s · Cael Yönetim" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/**
 * Separate shell for Cael staff. It never reuses the customer shell or
 * customer roles; non-staff get a 404 before anything renders.
 */
export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const context = await requirePlatformStaff();
  const items = context.mfa
    ? visibleSections(context.role).map(({ href, label }) => ({ href, label }))
    : [];
  return (
    <div data-app-shell data-admin-shell className="min-h-dvh bg-mist">
      <header className="bg-night text-white">
        <div className="mx-auto flex max-w-[78rem] flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="text-base font-semibold">Cael Yönetim</span>
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium">
              {platformRoleLabels[context.role]}
            </span>
          </div>
          <div className="order-3 w-full sm:order-none sm:w-auto sm:flex-1">
            {items.length ? <AdminNav items={items} /> : null}
          </div>
          <form action={logout} className="ml-auto">
            <button
              type="submit"
              className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-white/80 hover:bg-white/10 hover:text-white"
            >
              <LogOut aria-hidden="true" className="size-4" />
              Çıkış yap
            </button>
          </form>
        </div>
      </header>
      <div className="mx-auto max-w-[78rem] px-5 py-8 sm:px-8">{children}</div>
    </div>
  );
}
