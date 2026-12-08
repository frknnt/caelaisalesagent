import { PageContainer } from "@/components/layout/PageContainer";

export default function BusinessLoading() {
  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <div
        aria-busy="true"
        aria-label="İşletme türü yükleniyor"
        className="space-y-5"
      >
        <div className="h-10 w-60 animate-pulse rounded bg-black/10" />
        <div className="grid gap-3 md:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="h-80 animate-pulse rounded-[1.5rem] bg-black/5"
            />
          ))}
        </div>
      </div>
    </PageContainer>
  );
}
