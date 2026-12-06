import { PageContainer } from "@/components/layout/PageContainer";

export default function ImprovementsLoading() {
  return (
    <PageContainer width="wide" className="pt-8 pb-16">
      <div aria-busy="true">
        <p className="text-label text-accent">Human-approved improvement</p>
        <div className="mt-5 grid gap-3">
          {[0, 1].map((item) => (
            <div
              key={item}
              className="bg-mist rounded-card h-48 animate-pulse"
            />
          ))}
        </div>
        <span className="sr-only">Loading improvements</span>
      </div>
    </PageContainer>
  );
}
