"use client";

import Link from "next/link";

import { routes } from "@/data/navigation";

import { useSignedIn } from "./useSignedIn";

const primary =
  "bg-ink inline-flex min-h-11 items-center rounded-xl px-4 text-[0.9375rem] font-medium whitespace-nowrap text-white transition-colors hover:bg-[#262a33] max-[22rem]:hidden";

export function HeaderActions() {
  if (useSignedIn()) {
    return (
      <Link href="/app" className={primary}>
        Panele git
      </Link>
    );
  }
  return (
    <>
      <Link
        href={routes.signIn}
        className="hidden min-h-11 items-center rounded-xl bg-[#f2f3f5] px-4 text-[0.9375rem] font-medium text-[#1c2230] transition-colors hover:bg-[#e8eaee] sm:inline-flex"
      >
        Giriş yap
      </Link>
      <Link href={routes.startFree} className={primary}>
        Demo planla
      </Link>
    </>
  );
}
