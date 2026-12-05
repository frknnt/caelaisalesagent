import { PageContainer } from "@/components/layout/PageContainer";
export default function AnalyticsLoading() {
  return (
    <PageContainer width="wide" className="pt-8 pb-16">
      <div aria-busy="true">
        <p className="text-label text-accent">Conversion analytics</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div
              key={item}
              className="rounded-card h-28 animate-pulse bg-black/5"
            />
          ))}
        </div>
        <span className="sr-only">Loading analytics report</span>
      </div>
    </PageContainer>
  );
}
