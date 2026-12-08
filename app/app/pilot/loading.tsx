import { PageContainer } from "@/components/layout/PageContainer";

export default function PilotLoading() {
  return (
    <PageContainer width="wide" className="pt-8 pb-16">
      <div aria-busy="true">
        <p className="text-label text-accent">Pilot programı</p>
        <div className="rounded-card mt-5 h-28 animate-pulse bg-black/5" />
        <span className="sr-only">Pilot programı yükleniyor</span>
      </div>
    </PageContainer>
  );
}
