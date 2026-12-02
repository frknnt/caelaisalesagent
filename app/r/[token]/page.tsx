import { notFound } from "next/navigation";

import { InstantResultView } from "@/components/instant-results/InstantResultView";
import { getSharedResult } from "@/lib/instant-results/repository";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Shared result | Cael",
  robots: { index: false, follow: false },
};

export default async function SharedResultPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const result = await getSharedResult(token);
  if (!result) notFound();
  const publicResult = {
    id: result.id,
    templateKey: result.templateKey,
    templateName: result.templateName,
    vertical: result.vertical,
    title: result.title,
    sections: result.sections,
    narrative: result.narrative,
    assumptions: result.assumptions,
    sources: result.sources,
    disclaimer: result.disclaimer,
    structureHash: result.structureHash,
    createdAt: result.createdAt,
  };
  return (
    <main className="min-h-dvh bg-mist p-4 sm:p-8">
      <InstantResultView result={publicResult} shared />
    </main>
  );
}
