"use client";

import { ErrorFallback } from "@/components/feedback/ErrorFallback";

interface WorkspaceErrorProps {
  error: unknown;
  retry: () => void;
}

export default function WorkspaceError({ error, retry }: WorkspaceErrorProps) {
  return (
    <ErrorFallback
      error={error}
      retry={retry}
      title="Çalışma alanınız yüklenemedi"
      description="Yeniden deneyin; sorun sürerse destek ekibine başvurun."
      labels={{
        retry: "Tekrar dene",
        support: "Destek sayfası",
        reference: "Hata referansı",
      }}
    />
  );
}
