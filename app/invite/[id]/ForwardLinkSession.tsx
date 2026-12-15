"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * An invite link opened while someone else is signed in still carries the
 * invited user's session in the fragment, which the server cannot see. Hand
 * it to /auth/confirm so the page acts for the invited account.
 */
export function ForwardLinkSession({ next }: { next: string }) {
  const router = useRouter();
  useEffect(() => {
    const hash = window.location.hash;
    if (!/(^|[#&])(access_token|error_code)=/.test(hash)) return;
    router.replace(`/auth/confirm?next=${encodeURIComponent(next)}${hash}`);
  }, [next, router]);
  return null;
}
