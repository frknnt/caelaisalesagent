import { PageContainer } from "@/components/layout/PageContainer";

export default function RevenueLoading() {
  return (
    <PageContainer width="wide" className="pt-8 pb-16">
      <div aria-busy="true">
        <p className="text-label text-accent">Revenue intelligence</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div
              key={item}
              className="bg-mist h-32 animate-pulse rounded-card"
            />
          ))}
        </div>
        <span className="sr-only">Loading revenue report</span>
      </div>
    </PageContainer>
  );
}
