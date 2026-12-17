/** Signed in, but no workspace membership yet (for example a revoked one). */
export function NoWorkspace() {
  return (
    <div className="border-line bg-paper rounded-[1.5rem] border px-5 py-16 sm:px-8">
      <div className="mx-auto max-w-lg text-center">
        <h1 className="display-md font-normal">Henüz çalışma alanı yok</h1>
        <p className="text-body mt-3">
          Hesabınız bir çalışma alanına bağlı değil. Davet için çalışma alanı
          sahibine veya yöneticisine başvurun.
        </p>
      </div>
    </div>
  );
}
