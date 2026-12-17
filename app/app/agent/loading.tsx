import { PageContainer } from "@/components/layout/PageContainer";

export default function AgentSettingsLoading() {
  return (
    <div aria-busy="true">
      <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
        <div className="h-10 w-72 animate-pulse rounded-xl bg-fog" />
        <div className="mt-8 grid gap-6">
          <div className="h-[40rem] animate-pulse rounded-[1.25rem] bg-mist" />
          <div className="h-32 animate-pulse rounded-[1.25rem] bg-mist" />
        </div>
        <span className="sr-only">AI temsilcisi ayarları yükleniyor</span>
      </PageContainer>
    </div>
  );
}
