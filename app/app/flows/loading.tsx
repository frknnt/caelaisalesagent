import { PageContainer } from "@/components/layout/PageContainer";

export default function Loading() {
  return (
    <PageContainer width="wide" className="pt-8 pb-16">
      <div aria-busy="true">
        <p className="text-label text-accent">Akış tasarımı</p>
        <div className="mt-5 grid gap-3">
          {[0, 1].map((item) => (
            <div
              key={item}
              className="h-48 animate-pulse rounded-[1.25rem] bg-mist"
            />
          ))}
        </div>
        <span className="sr-only">Akış tasarımı yükleniyor</span>
      </div>
    </PageContainer>
  );
}
