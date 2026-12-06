"use client";

import { ErrorFallback } from "@/components/feedback/ErrorFallback";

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
      title="Revenue report unavailable"
      description="No CRM outcomes or revenue records were changed. Retry the read-only report."
      retry={reset}
    />
  );
}
