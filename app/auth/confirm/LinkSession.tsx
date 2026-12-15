"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import {
  linkNeedsPassword,
  readLinkError,
  readLinkSession,
  safeNextPath,
} from "@/lib/auth/password";
import { createClient } from "@/lib/supabase/client";

/**
 * Turns the session an e-mail link carries in the URL fragment into the
 * cookie session the server reads. The fragment is wiped before anything
 * else so the tokens do not stay in the address bar or history.
 */
export function LinkSession() {
  const router = useRouter();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const hash = window.location.hash;
    const next = safeNextPath(
      new URLSearchParams(window.location.search).get("next"),
    );
    window.history.replaceState(
      null,
      "",
      window.location.pathname + window.location.search,
    );
    const login = (error?: string) =>
      router.replace(
        `/login?${error ? `error=${error}&` : ""}next=${encodeURIComponent(next)}`,
      );

    const linkError = readLinkError(hash);
    if (linkError) {
      login(linkError === "otp_expired" ? "link_expired" : "callback");
      return;
    }
    const session = readLinkSession(hash);
    if (!session) {
      login();
      return;
    }
    createClient()
      .auth.setSession({
        access_token: session.accessToken,
        refresh_token: session.refreshToken,
      })
      .then(({ error }) => {
        if (error) return login("callback");
        router.replace(
          linkNeedsPassword(session.type)
            ? `/auth/set-password?next=${encodeURIComponent(next)}`
            : next,
        );
        router.refresh();
      });
  }, [router]);

  return (
    <p role="status" className="text-body mt-3">
      Bağlantınız doğrulanıyor…
    </p>
  );
}
