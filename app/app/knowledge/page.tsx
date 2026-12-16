import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ListChecks } from "lucide-react";

import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import {
  QA_ANSWER_MAX,
  QA_QUESTION_MAX,
  pageSizes,
  parseKnowledgeView,
} from "@/lib/knowledge/panel";
import { commerceProviderForWidget } from "@/lib/commerce/registry";
import type { CatalogProduct } from "@/lib/commerce/types";
import { createClient } from "@/lib/supabase/server";
import {
  SettingsPageHeader,
  settingsPill,
} from "../_components/SettingsPageHeader";
import { CatalogPanel } from "./_components/CatalogPanel";
import {
  CorrectionsPanel,
  type CorrectionDraft,
  type CorrectionRow,
} from "./_components/CorrectionsPanel";
import {
  KnowledgeWorkspace,
  type KnowledgeJobRow,
  type KnowledgeSizeRow,
  type KnowledgeSourceRow,
} from "./_components/KnowledgeWorkspace";

export const metadata: Metadata = {
  title: "Eğitim",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const errorLabels: Record<string, string> = {
  CORRUPT_DOCUMENT: "Belge okunamadı (CORRUPT_DOCUMENT).",
  SITE_NOT_FOUND: "Site bulunamadı.",
  INVALID_SOURCE: "Kaynak bilgileri geçersiz.",
  INVALID_SOURCE_TEXT: "Kaynak metni boş veya çok uzun.",
  INVALID_SOURCE_URL:
    "Geçerli ve kimlik bilgisi içermeyen bir HTTPS adresi girin.",
  SOURCE_HOST_NOT_ALLOWED: "Bu alan adı site için doğrulanmamış.",
  FILE_REQUIRED: "Bir dosya seçin.",
  INVALID_FILE: "Dosya geçersiz.",
  INVALID_SOURCE_TYPE: "Kaynak türü geçersiz.",
  SOURCE_ENQUEUE_FAILED: "Kaynak kuyruğa alınamadı.",
  SOURCE_UPLOAD_FAILED: "Dosya yüklenemedi.",
  SOURCE_DOCUMENT_FAILED: "Dosya kaydı oluşturulamadı.",
  JOB_REQUIRED: "İçeri aktarma işi seçilmedi.",
  JOB_RETRY_FAILED: "İş yeniden kuyruğa alınamadı.",
  INVALID_LIFECYCLE_CHANGE: "Kaynak yayın durumu geçersiz.",
  LIFECYCLE_CHANGE_FAILED: "Kaynak yayın durumu değiştirilemedi.",
  SOURCE_REQUIRED: "Bir kaynak seçin.",
  REINDEX_FAILED: "Kaynak yeniden eğitilemedi.",
  INVALID_QA_QUESTION: `Soru 2–${QA_QUESTION_MAX} karakter olmalı.`,
  INVALID_QA_ANSWER: `Cevap boş olamaz ve ${QA_ANSWER_MAX} karakteri geçemez.`,
  SELECTION_REQUIRED: "En az bir kaynak seçin.",
  INVALID_SELECTION: "Seçim geçersiz; en çok 100 kaynak seçebilirsiniz.",
  INVALID_ACTION: "Toplu işlem geçersiz.",
  DELETE_NOT_CONFIRMED: "Silme onayını işaretleyin.",
  SOURCE_IN_USE:
    "Kaynak yayınlanmış bir temsilci sürümünde kullanılıyor. Önce devre dışı bırakın.",
  DELETE_FAILED: "Kaynaklar silinemedi.",
  CORRECTION_MESSAGE_NOT_FOUND: "Düzeltilecek asistan yanıtı bulunamadı.",
  CORRECTION_FAILED: "Düzeltme kaydedilemedi.",
};

const allowedStatuses = new Set([
  "all",
  "ready",
  "processing",
  "pending",
  "failed",
  "approved",
  "disabled",
]);

export default async function KnowledgePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization();
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/knowledge");
    throw error;
  }

  const organizationId = context.activeMembership.organization_id;
  const params = await searchParams;
  const view = parseKnowledgeView(params);
  const query =
    typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const requestedStatus =
    typeof params.status === "string" ? params.status : "all";
  const status = allowedStatuses.has(requestedStatus) ? requestedStatus : "all";
  const client = await createClient();
  const [
    { data: sites, error: sitesError },
    { data: sources },
    { data: jobs },
    { data: sizes },
  ] = await Promise.all([
    client
      .from("sites")
      .select("id,name")
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("name"),
    client
      .from("knowledge_sources")
      .select(
        "id,site_id,name,canonical_url,source_type,status,progress,latest_error_code,updated_at,publication_status,freshness_checked_at,fresh_until",
      )
      .eq("organization_id", organizationId)
      .order("updated_at", { ascending: false }),
    client
      .from("ingestion_jobs")
      .select(
        "id,source_id,status,attempt_count,max_attempts,last_error_code,created_at,finished_at,next_attempt_at",
      )
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false }),
    client.rpc("knowledge_source_sizes", {
      p_organization_id: organizationId,
    }),
  ]);
  if (sitesError) throw new Error("knowledge_sites_unavailable");
  const requestedSite = typeof params.site === "string" ? params.site : "";
  const site =
    sites?.find((item) => item.id === requestedSite) ?? sites?.[0] ?? null;
  if (!site) redirect("/app/setup");

  const siteSources = ((sources ?? []) as KnowledgeSourceRow[]).filter(
    (source) => source.site_id === site.id,
  );
  const sourceIds = new Set(siteSources.map((source) => source.id));
  const siteJobs = ((jobs ?? []) as KnowledgeJobRow[]).filter((job) =>
    sourceIds.has(job.source_id),
  );
  const siteSizes = ((sizes ?? []) as KnowledgeSizeRow[]).filter((size) =>
    sourceIds.has(size.source_id),
  );
  const queued =
    params.queued && siteSources.find((source) => source.id === params.source);
  const failed = queued && queued.status === "failed";
  const notice = failed
    ? "Eğitim başarısız oldu. Kaynağın yanındaki açıklamayı kontrol edin."
    : queued && queued.status === "ready"
      ? "Eğitim tamamlandı. Kaynağı inceleyip yayınlayabilirsiniz."
      : noticeFrom(params);
  const showError = Boolean(params.error || failed);

  const { data: correctionData, error: correctionError } = await client
    .from("knowledge_corrections")
    .select(
      "id, created_at, conversation_id, source_id, knowledge_sources(name, status, publication_status)",
    )
    .eq("site_id", site.id)
    .order("created_at", { ascending: false })
    .limit(200);
  if (correctionError) throw new Error("knowledge_corrections_unavailable");
  const corrections: CorrectionRow[] = (correctionData ?? []).map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    conversationId: row.conversation_id,
    sourceId: row.source_id,
    question: row.knowledge_sources?.name ?? "",
    status: row.knowledge_sources?.status ?? "pending",
    publication: row.knowledge_sources?.publication_status ?? "draft",
  }));
  // "Yanıtı düzelt" from a chat log opens the answer here.
  let draft: CorrectionDraft | null = null;
  const messageParam = typeof params.message === "string" ? params.message : "";
  if (view.tab === "corrections" && /^[0-9a-f-]{36}$/i.test(messageParam)) {
    const { data: answer } = await client
      .from("messages")
      .select("id, body, reply_to, role, conversations!inner(site_id)")
      .eq("id", messageParam)
      .eq("role", "assistant")
      .eq("conversations.site_id", site.id)
      .maybeSingle();
    const { data: question } = answer?.reply_to
      ? await client
          .from("messages")
          .select("body")
          .eq("id", answer.reply_to)
          .maybeSingle()
      : { data: null };
    if (answer && question)
      draft = {
        messageId: answer.id,
        question: question.body,
        answer: answer.body,
      };
  }
  // The catalog is read live from the site's store; nothing is stored here.
  const store = commerceProviderForWidget(site.id);
  let products: CatalogProduct[] = [];
  if (view.tab === "catalog" && store && query)
    products = await store.search({
      organizationId,
      siteId: site.id,
      query,
      limit: 50,
    });
  const canManage = hasPermission(
    context.activeMembership.role,
    "knowledge:manage",
  );
  const canPreview = hasPermission(
    context.activeMembership.role,
    "agent:preview",
  );

  return (
    <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
      <SettingsPageHeader
        siteName={site.name}
        title="Eğitim"
        description="Temsilcinizin yanıt verirken kullanacağı web sayfalarını, dosyaları, metinleri ve soru-cevapları tek yerden yönetin."
        sites={sites ?? []}
        activeSiteId={site.id}
        basePath="/app/knowledge"
        actions={
          <Link
            href="/app/knowledge/review"
            className={`${settingsPill} border-ink bg-night text-white`}
          >
            <ListChecks aria-hidden="true" className="size-4" />
            Bilgi açıklarını incele
          </Link>
        }
      />

      {notice ? (
        <p
          role={showError ? "alert" : "status"}
          className={`mb-5 rounded-xl border px-4 py-3 ${showError ? "border-rose-ink bg-rose-soft text-rose-ink" : "border-mint bg-mint-soft text-mint-ink"}`}
        >
          {notice}
        </p>
      ) : null}

      <KnowledgeWorkspace
        now={new Date().getTime()}
        sites={sites ?? []}
        activeSiteId={site.id}
        sources={siteSources}
        jobs={siteJobs}
        sizes={siteSizes}
        tab={view.tab}
        query={query}
        status={status}
        per={pageSizes.includes(view.per) ? view.per : pageSizes[0]}
        page={view.page}
        canManage={canManage}
        canPreview={canPreview}
        correctionCount={corrections.length}
        corrections={
          <CorrectionsPanel
            siteId={site.id}
            rows={corrections}
            draft={draft}
            canManage={canManage}
          />
        }
        catalog={
          <CatalogPanel
            siteId={site.id}
            connected={Boolean(store)}
            query={query}
            products={products}
          />
        }
      />
    </PageContainer>
  );
}

function noticeFrom(params: Record<string, string | string[] | undefined>) {
  const count = Number(params.n ?? 0);
  if (params.bulk === "deleted") return `${count} kaynak silindi.`;
  if (params.bulk === "reindexed") {
    const skipped = Number(params.skipped ?? 0);
    return `${count} kaynak yeniden eğitim kuyruğuna alındı${skipped ? `; ${skipped} kaynak atlandı` : ""}.`;
  }
  if (params.corrected)
    return "Düzeltme kaydedildi ve eğitim kuyruğuna alındı. Eğitim bitince onaylayın.";
  if (params.queued) return "Kaynak eğitim kuyruğuna alındı.";
  if (params.duplicate)
    return "Bu kaynak zaten mevcut; yinelenen kayıt oluşturulmadı.";
  if (params.retried) return "Başarısız iş yeniden kuyruğa alındı.";
  if (params.reindexed) return "Kaynak yeniden eğitim kuyruğuna alındı.";
  if (params.lifecycle) return "Kaynağın yayın durumu güncellendi.";
  if (typeof params.error === "string")
    return errorLabels[params.error] ?? "Kaynak işlemi tamamlanamadı.";
  return null;
}
