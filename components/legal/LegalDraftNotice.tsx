/** Shown on every legal text until a lawyer has reviewed and approved it. */
export function LegalDraftNotice({ version }: { version: string }) {
  return (
    <aside
      role="note"
      aria-label="Taslak uyarısı"
      className="mb-8 rounded-card border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
    >
      <p className="font-semibold">Avukat kontrolü bekleyen taslak</p>
      <p className="mt-1">
        Bu metin hukuki inceleme tamamlanana kadar bilgilendirme amaçlı bir
        taslaktır ve bağlayıcı nihai metin değildir. Sürüm: {version}.
      </p>
    </aside>
  );
}
