"use client";
export default function ConversionError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <div
        role="alert"
        className="rounded-[1.25rem] border border-rose-ink bg-rose-soft p-5"
      >
        <h1 className="text-2xl font-medium">Dönüşüm editörü kullanılamıyor</h1>
        <p className="mt-2">
          Form yapılandırması yüklenemedi. Hiçbir değişiklik yayınlanmadı.
        </p>
        <button
          className="focus-ring mt-4 min-h-11 rounded-full border border-ink bg-ink px-5 text-white"
          onClick={reset}
        >
          Tekrar dene
        </button>
      </div>
    </main>
  );
}
