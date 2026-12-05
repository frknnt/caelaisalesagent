"use client";

import { PageContainer } from "@/components/layout/PageContainer";

export default function BillingError({ reset }: { reset: () => void }) {
  return (
    <PageContainer width="text" className="pt-8 pb-16 sm:pt-12">
      <section
        className="rounded-card border-line bg-paper border p-7"
        role="alert"
      >
        <p className="text-label text-accent">Billing unavailable</p>
        <h1 className="display-sm mt-2">Usage could not be loaded</h1>
        <p className="text-body mt-3">
          No entitlement, usage, or invoice data was changed.
        </p>
        <button
          className="focus-ring mt-5 min-h-11 rounded-full bg-black px-5 text-white"
          type="button"
          onClick={reset}
        >
          Try again
        </button>
      </section>
    </PageContainer>
  );
}
