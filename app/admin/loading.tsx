export default function AdminLoading() {
  return (
    <div aria-busy="true">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-black/5" />
      <div className="mt-6 h-64 animate-pulse rounded-2xl bg-black/5" />
      <span className="sr-only">Yönetim paneli yükleniyor</span>
    </div>
  );
}
