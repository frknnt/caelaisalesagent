"use client";
import { ErrorFallback } from "@/components/feedback/ErrorFallback";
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
      title="Pilot program unavailable"
      description="The event ledger could not be loaded. No events were changed."
      retry={reset}
    />
  );
}
