export default function WorkspaceLoading() {
  return (
    <div aria-busy="true" className="px-5 pt-7 sm:px-8 sm:pt-9">
      <div className="h-9 w-48 animate-pulse rounded-xl bg-black/5" />
      <div className="mt-3 h-5 w-72 animate-pulse rounded-lg bg-black/5" />
      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-16 animate-pulse rounded-2xl bg-black/5"
          />
        ))}
      </div>
      <div className="mt-7 grid gap-4 lg:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="h-72 animate-pulse rounded-[1.5rem] bg-black/5"
          />
        ))}
      </div>
      <span className="sr-only">Çalışma alanı yükleniyor</span>
    </div>
  );
}
