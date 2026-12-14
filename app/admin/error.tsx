"use client";

import { ErrorFallback } from "@/components/feedback/ErrorFallback";
import { panelErrorLabels } from "@/components/feedback/errorLabels";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorFallback
      error={error}
      title="Yönetim paneli yüklenemedi"
      description="Veriler okunamadı. Hiçbir müşteri kaydı değiştirilmedi."
      labels={panelErrorLabels}
      retry={reset}
    />
  );
}
