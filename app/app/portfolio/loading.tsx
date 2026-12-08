import { PageContainer } from "@/components/layout/PageContainer";

export default function PortfolioLoading() {
  return (
    <PageContainer width="wide" className="pt-8 pb-16">
      <div aria-busy="true">
        <p className="text-label text-accent">Ajans portföyü</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div
              key={item}
              className="rounded-card bg-black/5 h-28 animate-pulse"
            />
          ))}
        </div>
        <span className="sr-only">Ajans portföyü yükleniyor</span>
      </div>
    </PageContainer>
  );
}
