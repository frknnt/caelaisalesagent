"use client";

import { ErrorFallback } from "@/components/feedback/ErrorFallback";

export default function FlowError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorFallback
      error={error}
      title="Akış tasarımına ulaşılamıyor"
      description="Hiçbir şey kaydedilmedi veya yayınlanmadı; ziyaretçiler yayınlanmış formu görmeye devam ediyor. Sayfayı yeniden deneyin."
      retry={reset}
    />
  );
}
