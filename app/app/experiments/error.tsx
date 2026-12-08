"use client";

import { ErrorFallback } from "@/components/feedback/ErrorFallback";
import { panelErrorLabels } from "@/components/feedback/errorLabels";

export default function ExperimentsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorFallback
      error={error}
      title="Deneyler kullanılamıyor"
      description="Hiçbir atama, gösterim veya kazanan değiştirilmedi. Ziyaretçiler yayındaki soruyu görmeye devam ediyor. Sayfayı yeniden deneyin."
      labels={panelErrorLabels}
      retry={reset}
    />
  );
}
