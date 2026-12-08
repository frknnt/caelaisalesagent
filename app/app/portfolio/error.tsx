"use client";

import { ErrorFallback } from "@/components/feedback/ErrorFallback";
import { panelErrorLabels } from "@/components/feedback/errorLabels";

export default function PortfolioError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorFallback
      error={error}
      title="Portföy kullanılamıyor"
      description="Müşteri çalışma alanı verileri yüklenemedi. Hiçbir değişiklik yapılmadı."
      labels={panelErrorLabels}
      retry={reset}
    />
  );
}
