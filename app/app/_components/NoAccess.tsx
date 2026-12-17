import Link from "next/link";

/** The page exists, but the active role may not open it. */
export function NoAccess() {
  return (
    <div className="border-line bg-paper rounded-[1.5rem] border px-5 py-16 sm:px-8">
      <div className="mx-auto max-w-lg text-center">
        <h1 className="display-md font-normal">Bu sayfa için yetkiniz yok</h1>
        <p className="text-body mt-3">
          Bu sayfayı mevcut rolünüzle açamazsınız. Erişim için çalışma alanı
          sahibine veya yöneticisine başvurun.
        </p>
        <Link
          href="/app/overview"
          className="focus-ring bg-ink mt-6 inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold text-white hover:bg-black"
        >
          Genel bakışa dön
        </Link>
      </div>
    </div>
  );
}
