"use client";

import { ErrorFallback } from "@/components/feedback/ErrorFallback";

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
      title="Portfolio unavailable"
      description="Client workspace data could not be loaded. No changes were made."
      retry={reset}
    />
  );
}
