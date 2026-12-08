import Link from "next/link";

import { Logo } from "@/components/brand/Logo";
import { routes } from "@/data/navigation";

import { DesktopNavigation } from "./DesktopNavigation";
import { MobileNavigation } from "./MobileNavigation";

/**
 * A floating bar: logo left, links centred, sign-in and the primary action
 * right. The strip around it is transparent so the page shows through.
 */
export function Header() {
  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-5 sm:pt-4">
      <div className="mx-auto grid h-16 w-full max-w-[68rem] grid-cols-[1fr_auto] items-center gap-3 rounded-2xl border border-[#eceef1] bg-white/85 pr-2.5 pl-4 shadow-[0_10px_30px_-22px_rgb(15_20_30/0.35)] backdrop-blur-md sm:pl-5 lg:grid-cols-[1fr_auto_1fr]">
        <Logo />
        <DesktopNavigation />
        <div className="flex items-center justify-end gap-2">
          <Link
            href={routes.signIn}
            className="hidden min-h-11 items-center rounded-xl bg-[#f2f3f5] px-4 text-[0.9375rem] font-medium text-[#1c2230] transition-colors hover:bg-[#e8eaee] sm:inline-flex"
          >
            Giriş yap
          </Link>
          <Link
            href={routes.startFree}
            className="bg-ink inline-flex min-h-11 items-center rounded-xl px-4 text-[0.9375rem] font-medium whitespace-nowrap text-white transition-colors hover:bg-[#262a33] max-[22rem]:hidden"
          >
            Ücretsiz başla
          </Link>
          <MobileNavigation />
        </div>
      </div>
    </header>
  );
}
