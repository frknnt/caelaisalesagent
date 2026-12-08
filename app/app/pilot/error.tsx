"use client";
import { ErrorFallback } from "@/components/feedback/ErrorFallback";
import { panelErrorLabels } from "@/components/feedback/errorLabels";
export default function PilotError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorFallback
      error={error}
      title="Pilot programı kullanılamıyor"
      description="Olay kayıtları yüklenemedi. Hiçbir olay değiştirilmedi."
      labels={panelErrorLabels}
      retry={reset}
    />
  );
}
