import { PageContainer } from "@/components/layout/PageContainer";

export default function AgentSettingsLoading() {
  return (
    <div aria-busy="true">
      <PageContainer width="wide" className="py-10">
        <div className="h-10 w-72 animate-pulse bg-fog" />
        <div className="mt-8 grid gap-6 xl:grid-cols-2">
          <div className="h-[40rem] animate-pulse bg-mist" />
          <div className="h-80 animate-pulse bg-mist" />
        </div>
        <span className="sr-only">AI temsilcisi ayarları yükleniyor</span>
      </PageContainer>
    </div>
  );
}
