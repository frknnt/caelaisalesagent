import { PageContainer } from "@/components/layout/PageContainer";

export default function OnboardingLoading() {
  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <div
        aria-busy="true"
        aria-label="Yayına alma kontrol listesi yükleniyor"
        className="space-y-5"
      >
        <div className="h-10 w-72 animate-pulse rounded bg-black/10" />
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="h-40 animate-pulse rounded-card bg-black/5"
          />
        ))}
      </div>
    </PageContainer>
  );
}
