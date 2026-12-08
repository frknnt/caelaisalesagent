"use client";

import { ErrorFallback } from "@/components/feedback/ErrorFallback";
import { panelErrorLabels } from "@/components/feedback/errorLabels";

export default function AgentSettingsError({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <ErrorFallback
      error={error}
      retry={reset}
      title="AI temsilcisi ayarları yüklenemedi"
      description="Hiçbir ayar değiştirilmedi. Sayfayı yeniden yüklemeyi deneyin."
      labels={panelErrorLabels}
    />
  );
}
