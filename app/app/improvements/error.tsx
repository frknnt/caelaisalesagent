"use client";

import { ErrorFallback } from "@/components/feedback/ErrorFallback";
import { panelErrorLabels } from "@/components/feedback/errorLabels";

export default function ImprovementsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorFallback
      error={error}
      title="İyileştirmeler kullanılamıyor"
      description="Hiçbir taslak yayınlanmadı ve hiçbir form değişmedi. Ziyaretçiler yayındaki formu görmeye devam ediyor. Sayfayı yeniden deneyin."
      labels={panelErrorLabels}
      retry={reset}
    />
  );
}
