"use client";

import { ErrorFallback } from "@/components/feedback/ErrorFallback";
import { panelErrorLabels } from "@/components/feedback/errorLabels";

export default function RevenueError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorFallback
      error={error}
      title="Gelir raporu kullanılamıyor"
      description="Hiçbir CRM sonucu veya gelir kaydı değiştirilmedi. Salt okunur raporu yeniden deneyin."
      labels={panelErrorLabels}
      retry={reset}
    />
  );
}
