export default function PublicConversionNotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-mist p-4">
      <section className="panel-surface w-full max-w-xl p-6 text-center">
        <p className="text-sm font-semibold text-violet-ink">
          Form unavailable
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-ink">
          This form is not published.
        </h1>
        <p className="mt-3 text-body">
          Ask the site owner for an active link, then try again.
        </p>
      </section>
    </main>
  );
}
