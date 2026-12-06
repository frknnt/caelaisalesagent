import { FakeCommerceProvider } from "@/lib/commerce/adapters/harness";
import { isTestHarnessEnabled } from "@/lib/runtime/harness-gate";

import type { IdentityChannel } from "./service";
import type { CommerceProvider } from "./types";

type Env = Readonly<Record<string, string | undefined>>;

/** Build-time constant (next.config.ts); a standard build can never sell fake. */
const harnessBuild = () => process.env.CAEL_HARNESS_BUILD === "1";

const shared = globalThis as typeof globalThis & {
  __caelFakeCommerce?: FakeCommerceProvider;
  __caelFakeIdentityCodes?: Map<string, string>;
};

/**
 * Registered commerce providers. No real provider adapter exists yet (no
 * account, ADR-20261206-voice-ve-e-ticaret-aksiyonlari): outside the local
 * test harness every lookup is null and commerce stays off. A real adapter
 * is added here; tools, routes and the database stay as they are.
 */
export function resolveCommerceProvider(
  name: string,
  env: Env = process.env,
): CommerceProvider | null {
  if (name !== "fake" || !harnessBuild() || !isTestHarnessEnabled(env))
    return null;
  return (shared.__caelFakeCommerce ??= new FakeCommerceProvider());
}

/** Harness fixture: the one seed site whose widget sells (tenant B). */
export const HARNESS_COMMERCE_SITE_ID = "b0000000-0000-4000-8000-000000000101";

/** The provider commerce tools use for a widget site; null = commerce off. */
export function commerceProviderForWidget(
  siteId: string,
  env: Env = process.env,
) {
  return siteId === HARNESS_COMMERCE_SITE_ID
    ? resolveCommerceProvider("fake", env)
    : null;
}

/** One-time code delivery. Harness only: codes stay in this process. */
export function resolveIdentityChannel(
  env: Env = process.env,
): IdentityChannel | null {
  if (!harnessBuild() || !isTestHarnessEnabled(env)) return null;
  const codes = (shared.__caelFakeIdentityCodes ??= new Map());
  return {
    async sendCode({ contact, code }) {
      codes.set(contact, code);
    },
  };
}
