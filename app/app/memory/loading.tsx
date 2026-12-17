import { PageContainer } from "@/components/layout/PageContainer";

export default function ConversationMemoryLoading() {
  return (
    <div aria-busy="true">
      <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
        <div className="h-10 w-72 animate-pulse rounded-xl bg-fog" />
        <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_22rem]">
          <div className="h-[34rem] animate-pulse rounded-[1.25rem] bg-mist" />
          <div className="h-80 animate-pulse rounded-[1.25rem] bg-mist" />
        </div>
        <span className="sr-only">Özet ve hafıza ayarları yükleniyor</span>
      </PageContainer>
    </div>
  );
}

