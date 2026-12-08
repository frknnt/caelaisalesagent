"use client";

import { PageContainer } from "@/components/layout/PageContainer";

export default function OnboardingError({ reset }: { reset: () => void }) {
  return (
    <PageContainer width="text" className="pt-8 pb-16 sm:pt-12">
      <section
        className="rounded-card border-line bg-paper border p-7"
        role="alert"
      >
        <p className="text-label text-accent">Kontrol listesi kullanılamıyor</p>
        <h1 className="display-sm mt-2">
          Yayına alma kontrol listesi yüklenemedi
        </h1>
        <p className="text-body mt-3">
          Hiçbir site, AI temsilcisi veya yayın durumu değiştirilmedi.
        </p>
        <button
          className="focus-ring mt-5 min-h-11 rounded-full bg-black px-5 text-white"
          type="button"
          onClick={reset}
        >
          Tekrar dene
        </button>
      </section>
    </PageContainer>
  );
}
