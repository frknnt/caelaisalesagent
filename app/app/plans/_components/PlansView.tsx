import { PlanCatalog } from "@/components/pricing/PlanCatalog";
import type { LineDefinition } from "@/lib/workspace/assistant-line";

export function PlansView({ line }: { line: LineDefinition }) {
  return (
    <PlanCatalog
      initialLine={line.key}
      freeCta={{ label: "Ücretsiz devam et", href: "/app" }}
      changeLineHref="/app/business"
      heading={
        <>
          <h1 className="font-display text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
            Planınızı seçin
          </h1>
          <p className="text-body mt-1">
            {line.label} hattı için planlar. Her hesap ücretsiz planla başlar.
          </p>
        </>
      }
    />
  );
}
