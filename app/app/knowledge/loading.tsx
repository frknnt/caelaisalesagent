import { PageContainer } from "@/components/layout/PageContainer";

export default function KnowledgeLoading() {
  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <div
        role="status"
        aria-label="Eğitim kaynakları yükleniyor"
        className="animate-pulse"
      >
        <div className="h-10 w-72 rounded-xl bg-fog" />
        <div className="mt-8 grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
          <div className="h-[32rem] rounded-[1.25rem] bg-mist" />
          <div className="h-[38rem] rounded-[1.25rem] bg-mist" />
        </div>
        <span className="sr-only">Eğitim kaynakları yükleniyor…</span>
      </div>
    </PageContainer>
  );
}
