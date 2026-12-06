"use client";

import { ErrorFallback } from "@/components/feedback/ErrorFallback";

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
      title="Experiments unavailable"
      description="No assignment, exposure or winner was changed. Visitors keep seeing the published question. Retry the page."
      retry={reset}
    />
  );
}
