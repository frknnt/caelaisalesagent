"use client";

import { ErrorFallback } from "@/components/feedback/ErrorFallback";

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
      title="Improvements unavailable"
      description="No draft was published and no form changed. Visitors keep seeing the published form. Retry the page."
      retry={reset}
    />
  );
}
