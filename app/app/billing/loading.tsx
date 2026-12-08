import { PageContainer } from "@/components/layout/PageContainer";

export default function BillingLoading() {
  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <div
        aria-busy="true"
        aria-label="Plan ve kullanım yükleniyor"
        className="space-y-5"
      >
        <div className="h-10 w-72 animate-pulse rounded bg-black/10" />
        <div className="h-48 animate-pulse rounded-card bg-black/5" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 7 }, (_, index) => (
            <div
              key={index}
              className="h-40 animate-pulse rounded-card bg-black/5"
            />
          ))}
        </div>
      </div>
    </PageContainer>
  );
}
