"use client";

import { ErrorFallback } from "@/components/feedback/ErrorFallback";

export default function KnowledgeReviewError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorFallback
      error={error}
      title="Knowledge review unavailable"
      description="Nothing was approved and production knowledge did not change. Visitors keep the approved versions. Retry the page."
      retry={reset}
    />
  );
}
