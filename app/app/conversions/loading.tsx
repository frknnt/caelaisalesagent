import { PageContainer } from "@/components/layout/PageContainer";
export default function ConversionLoading() {
  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <div aria-busy="true" aria-live="polite">
        <p className="text-sm text-body">Dönüşüm editörü yükleniyor</p>
        <div className="mt-4 h-72 animate-pulse rounded-[1.25rem] bg-mist motion-reduce:animate-none" />
      </div>
    </PageContainer>
  );
}
