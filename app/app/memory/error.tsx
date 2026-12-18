"use client";

import { PageContainer } from "@/components/layout/PageContainer";

export default function ConversationMemoryError({
  reset,
}: {
  reset: () => void;
}) {
  return (
    <PageContainer width="text" className="pt-8 pb-16 sm:pt-12">
      <section
        className="border-line bg-paper rounded-[1.5rem] border p-7"
        role="alert"
      >
        <h1 className="display-sm">Özet ve hafıza ayarları yüklenemedi</h1>
        <p className="text-body mt-3">
          Hiçbir ayar değiştirilmedi. Biraz sonra tekrar deneyin.
        </p>
        <button
          type="button"
          onClick={reset}
          className="focus-ring mt-5 min-h-11 rounded-full bg-black px-5 text-white"
        >
          Tekrar dene
        </button>
      </section>
    </PageContainer>
  );
}
