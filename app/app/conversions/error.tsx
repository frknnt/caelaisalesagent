"use client";
export default function ConversionError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <div role="alert" className="border border-rose-ink bg-rose-soft p-5">
        <h1 className="text-2xl font-medium">Conversion editor unavailable</h1>
        <p className="mt-2">
          The form configuration could not be loaded. No changes were published.
        </p>
        <button
          className="focus-ring mt-4 min-h-11 border border-ink bg-ink px-5 text-white"
          onClick={reset}
        >
          Try Again
        </button>
      </div>
    </main>
  );
}
