export default function PublicConversionLoading() {
  return (
    <main className="grid min-h-dvh place-items-center bg-mist p-4">
      <div
        className="w-full max-w-2xl animate-pulse rounded-panel border border-line bg-paper p-6"
        role="status"
      >
        <span className="sr-only">Loading form</span>
        <div className="h-5 w-24 rounded bg-fog" />
        <div className="mt-3 h-8 w-2/3 rounded bg-fog" />
        <div className="mt-8 h-12 rounded bg-fog" />
        <div className="mt-4 h-12 rounded bg-fog" />
      </div>
    </main>
  );
}
