"use client";

import { ErrorFallback } from "@/components/feedback/ErrorFallback";

export default function AgentSettingsError({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <ErrorFallback
      error={error}
      retry={reset}
      title="Agent settings could not be loaded"
      description="No settings were changed. Try loading the page again."
    />
  );
}
