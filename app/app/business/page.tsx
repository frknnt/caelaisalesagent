import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import { lineDefinitions, lineOrDefault } from "@/lib/workspace/assistant-line";
import { loadAssistantLine } from "@/lib/workspace/assistant-line-repository";

import { LineChooser } from "../_components/LineChooser";
import {
  IntegrationCatalog,
  TemplatePackList,
} from "../_components/LineSections";

export const metadata: Metadata = {
  title: "İşletme türü",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function BusinessPage() {
  let context;
  try {
    context = await requireAuthorization("content:read");
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/business");
    throw error;
  }
  const membership = context.activeMembership;
  const state = await loadAssistantLine(membership.organization_id);
  if (state.status === "error") throw new Error("assistant_line_unavailable");

  const canChoose = hasPermission(membership.role, "organization:update");
  const current = state.status === "chosen" ? state.line : undefined;
  const line = lineDefinitions[lineOrDefault(current)];

  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <h1 className="font-display text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
        İşletme türü
      </h1>
      <p className="text-body mt-1 max-w-[40rem]">
        {current
          ? `${membership.organization_name} şu an ${line.label} hattında. Seçim önerilen adımları, entegrasyon listesini ve şablon paketlerini belirler; planınızı ve verinizi değiştirmez.`
          : `${membership.organization_name} için henüz bir tür seçilmedi. Seçilene kadar panel Genel düzende gösterilir.`}
      </p>

      <h2 className="mt-8 text-[1.0625rem] font-semibold tracking-tight">
        Hattınızı seçin
      </h2>
      <div className="mt-3">
        {canChoose ? (
          <LineChooser current={current} />
        ) : (
          <p
            role="note"
            className="bg-mist text-body rounded-2xl px-4 py-3 text-sm"
          >
            İşletme türünü yalnız çalışma alanı sahibi veya yöneticisi
            değiştirebilir.
          </p>
        )}
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <IntegrationCatalog line={line} />
        <TemplatePackList line={line} />
      </div>
    </PageContainer>
  );
}
