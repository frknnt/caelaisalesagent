import { PageContainer } from "@/components/layout/PageContainer";

export default function ExperimentsLoading() {
  return (
    <PageContainer width="wide" className="pt-8 pb-16">
      <div aria-busy="true">
        <p className="text-label text-accent">Soru düzeyinde CRO</p>
        <div className="mt-5 grid gap-3 xl:grid-cols-2">
          {[0, 1].map((item) => (
            <div
              key={item}
              className="bg-mist h-48 animate-pulse rounded-card"
            />
          ))}
        </div>
        <span className="sr-only">Deneyler yükleniyor</span>
      </div>
    </PageContainer>
  );
}
