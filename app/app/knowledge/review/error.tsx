"use client";

import { ErrorFallback } from "@/components/feedback/ErrorFallback";

export default function KnowledgeReviewError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorFallback
      error={error}
      title="Bilgi incelemeye ulaşılamıyor"
      description="Hiçbir şey onaylanmadı ve yayındaki bilgiler değişmedi. Ziyaretçiler onaylı sürümleri görmeye devam ediyor. Sayfayı yeniden deneyin."
      retry={reset}
    />
  );
}
