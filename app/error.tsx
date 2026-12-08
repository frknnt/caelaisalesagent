"use client";

import { ErrorFallback } from "@/components/feedback/ErrorFallback";

interface ErrorPageProps {
  error: unknown;
  retry: () => void;
}

export default function ErrorPage({ error, retry }: ErrorPageProps) {
  return (
    <ErrorFallback
      error={error}
      retry={retry}
      title="Bir şeyler ters gitti"
      description="Sayfa yüklenemedi. Tekrar deneyin; sorun sürerse destek sayfasını ziyaret edin."
      labels={{
        retry: "Tekrar dene",
        support: "Destek sayfası",
        reference: "Hata referansı",
      }}
    />
  );
}
