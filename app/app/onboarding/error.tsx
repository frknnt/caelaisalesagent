"use client";

import { PageContainer } from "@/components/layout/PageContainer";

export default function OnboardingError({ reset }: { reset: () => void }) {
  return (
    <PageContainer width="text" className="pt-8 pb-16 sm:pt-12">
      <section
        className="rounded-card border-line bg-paper border p-7"
        role="alert"
      >
        <p className="text-label text-accent">Checklist unavailable</p>
        <h1 className="display-sm mt-2">
          The launch checklist could not be loaded
        </h1>
        <p className="text-body mt-3">
          No site, agent or publish state was changed.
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
