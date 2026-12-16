"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAuthorization } from "@/lib/auth/guard";
import { canonicalSourceKey, sha256 } from "@/lib/knowledge/hash";
import { validateFile } from "@/lib/knowledge/file-validation";
import { createEmbeddingProvider } from "@/lib/knowledge/embeddings";
import {
  knowledgeTabs,
  qaSource,
  tabOfSourceType,
} from "@/lib/knowledge/panel";
import {
  knowledgeReturnUrl,
  siteCandidate,
  type KnowledgeReturn,
} from "@/lib/knowledge/return-url";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const safeName = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120) || "source";

/** The tab a form came from, so every answer lands back on it. */
const tabOf = (formData: FormData) => {
  const tab = String(formData.get("tab") ?? "");
  return knowledgeTabs.some((item) => item.key === tab) ? tab : null;
};

/**
 * The tab and site a form came from, so every answer lands back on them. The
 * site is kept only when it belongs to the caller's organization: another
 * tenant's site id never reaches the URL.
 */
async function returnTo(
  formData: FormData,
  organizationId: string,
  tab = tabOf(formData),
): Promise<KnowledgeReturn> {
  const candidate = siteCandidate(formData);
  if (!candidate) return { tab, site: null };
  const client = await createClient();
  const { data } = await client
    .from("sites")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("id", candidate)
    .maybeSingle();
  return { tab, site: data ? candidate : null };
}

const back = (to: KnowledgeReturn, query: string) =>
  knowledgeReturnUrl(to, query);

const fail = (code: string, to: KnowledgeReturn): never =>
  redirect(back(to, `error=${encodeURIComponent(code)}`));

export async function addKnowledgeSource(formData: FormData) {
  const context = await requireAuthorization("knowledge:manage");
  const organizationId = context.activeMembership.organization_id;
  const siteId = String(formData.get("siteId") ?? "");
  const sourceType = String(formData.get("sourceType") ?? "");
  const to = await returnTo(
    formData,
    organizationId,
    tabOf(formData) ?? tabOfSourceType(sourceType),
  );
  const bad = (code: string): never => fail(code, to);
  // ChatLab's Q&A: a question and an answer become one FAQ source.
  const qa =
    sourceType === "faq" && formData.has("question")
      ? qaSource(
          String(formData.get("question") ?? ""),
          String(formData.get("answer") ?? ""),
        )
      : null;
  if (qa && "error" in qa) return bad(qa.error);
  const name = qa ? qa.name : String(formData.get("name") ?? "").trim();
  if (!siteId || !name || name.length < 2 || name.length > 160)
    bad("INVALID_SOURCE");
  // The add form's own site field is the target; it must be this tenant's.
  if (to.site !== siteId.toLowerCase()) bad("SITE_NOT_FOUND");

  let sourceKey = "";
  let contentHash = "";
  let canonicalUrl: string | null = null;
  let inputText: string | null = null;
  let validatedFile: Awaited<ReturnType<typeof validateFile>> | null = null;

  if (sourceType === "manual" || sourceType === "faq") {
    inputText = qa ? qa.text : String(formData.get("text") ?? "").trim();
    if (!inputText || Buffer.byteLength(inputText) > 1_048_576)
      bad("INVALID_SOURCE_TEXT");
    contentHash = sha256(inputText);
    sourceKey = canonicalSourceKey(`${sourceType}:${contentHash}`);
  } else if (sourceType === "site" || sourceType === "url") {
    try {
      const url = new URL(String(formData.get("url") ?? ""));
      if (url.protocol !== "https:" || url.username || url.password)
        bad("INVALID_SOURCE_URL");
      url.hash = "";
      canonicalUrl = url.toString();
    } catch {
      bad("INVALID_SOURCE_URL");
    }
    if (!canonicalUrl) return bad("INVALID_SOURCE_URL");
    const canonicalUrlValue = canonicalUrl;
    const client = await createClient();
    const { data: domain } = await client
      .from("domains")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("site_id", siteId)
      .eq("hostname", new URL(canonicalUrlValue).hostname.toLowerCase())
      .not("verified_at", "is", null)
      .maybeSingle();
    if (!domain) bad("SOURCE_HOST_NOT_ALLOWED");
    contentHash = sha256(canonicalUrlValue);
    sourceKey = canonicalSourceKey(`${sourceType}:${canonicalUrlValue}`);
  } else if (sourceType === "file") {
    const file = formData.get("file");
    if (!file || typeof file === "string") return bad("FILE_REQUIRED");
    try {
      const validated = await validateFile({
        bytes: new Uint8Array(await file.arrayBuffer()),
        fileName: file.name,
        declaredMimeType: file.type,
      });
      validatedFile = validated;
      sourceKey = canonicalSourceKey(`file:${validated.sha256}`);
      contentHash = validated.sha256;
    } catch (error) {
      bad(error instanceof Error ? error.message : "INVALID_FILE");
    }
  } else bad("INVALID_SOURCE_TYPE");

  const client = await createClient();
  const { data, error } = await client.rpc("enqueue_knowledge_source", {
    p_organization_id: organizationId,
    p_site_id: siteId,
    p_source_type: sourceType,
    p_name: name,
    p_source_key: sourceKey,
    p_content_sha256: contentHash,
    p_max_attempts: 3,
    ...(canonicalUrl === null ? {} : { p_canonical_url: canonicalUrl }),
    ...(inputText === null ? {} : { p_input_text: inputText }),
  });
  const queued = data?.[0];
  if (error || !queued) return bad("SOURCE_ENQUEUE_FAILED");
  const queuedSource = queued;

  if (validatedFile && !queuedSource.is_duplicate) {
    const admin = createAdminClient();
    const storagePath = `${organizationId}/${siteId}/${validatedFile.sha256}/${safeName(validatedFile.fileName)}`;
    const uploaded = await admin.storage
      .from("knowledge-sources")
      .upload(storagePath, validatedFile.bytes, {
        contentType: validatedFile.mimeType,
        upsert: false,
      });
    if (
      uploaded.error &&
      !/already exists|duplicate/i.test(uploaded.error.message)
    )
      bad("SOURCE_UPLOAD_FAILED");
    const { error: documentError } = await admin.from("documents").insert({
      organization_id: organizationId,
      site_id: siteId,
      source_id: queuedSource.source_id,
      version_id: queuedSource.version_id,
      title: validatedFile.fileName.slice(0, 300),
      mime_type: validatedFile.mimeType,
      byte_size: validatedFile.bytes.byteLength,
      content_sha256: validatedFile.sha256,
      storage_bucket: "knowledge-sources",
      storage_path: storagePath,
      malware_status: "pending",
      raw_retention_until: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    });
    if (documentError) bad("SOURCE_DOCUMENT_FAILED");
  }

  revalidatePath("/app/knowledge");
  const outcome = queuedSource.is_duplicate
    ? "duplicate=1"
    : `queued=1&source=${queuedSource.source_id}`;
  redirect(back(to, outcome));
}

export async function retryKnowledgeJob(formData: FormData) {
  const context = await requireAuthorization("knowledge:manage");
  const organizationId = context.activeMembership.organization_id;
  const jobId = String(formData.get("jobId") ?? "");
  const to = await returnTo(formData, organizationId);
  if (!jobId) fail("JOB_REQUIRED", to);
  const client = await createClient();
  const { error } = await client.rpc("retry_ingestion_job", {
    p_job_id: jobId,
  });
  if (error) fail("JOB_RETRY_FAILED", to);
  revalidatePath("/app/knowledge");
  redirect(back(to, "retried=1"));
}

export async function setKnowledgeSourceLifecycle(formData: FormData) {
  const context = await requireAuthorization("knowledge:manage");
  const organizationId = context.activeMembership.organization_id;
  const sourceId = String(formData.get("sourceId") ?? "");
  const publicationStatus = String(formData.get("publicationStatus") ?? "");
  const to = await returnTo(formData, organizationId);
  if (
    !sourceId ||
    !["draft", "approved", "disabled"].includes(publicationStatus)
  )
    fail("INVALID_LIFECYCLE_CHANGE", to);
  const client = await createClient();
  const { error } = await client.rpc("set_knowledge_source_lifecycle", {
    p_source_id: sourceId,
    p_publication_status: publicationStatus,
  });
  if (error) fail("LIFECYCLE_CHANGE_FAILED", to);
  revalidatePath("/app/knowledge");
  redirect(back(to, `lifecycle=${publicationStatus}`));
}

export async function reindexKnowledgeSource(formData: FormData) {
  const context = await requireAuthorization("knowledge:manage");
  const organizationId = context.activeMembership.organization_id;
  const sourceId = String(formData.get("sourceId") ?? "");
  const to = await returnTo(formData, organizationId);
  if (!sourceId) fail("SOURCE_REQUIRED", to);
  const client = await createClient();
  const { error } = await client.rpc("request_knowledge_reindex", {
    p_source_id: sourceId,
  });
  if (error) fail("REINDEX_FAILED", to);
  revalidatePath("/app/knowledge");
  redirect(back(to, "reindexed=1"));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** ChatLab's "Retrain selected" and "Delete selected" for one tab's list. */
export async function bulkKnowledgeAction(formData: FormData) {
  const context = await requireAuthorization("knowledge:manage");
  const organizationId = context.activeMembership.organization_id;
  const to = await returnTo(formData, organizationId);
  const ids = [...new Set(formData.getAll("sourceId").map(String))];
  if (!ids.length) fail("SELECTION_REQUIRED", to);
  if (ids.length > 100 || !ids.every((id) => UUID.test(id)))
    fail("INVALID_SELECTION", to);
  const client = await createClient();
  const intent = String(formData.get("intent") ?? "");

  if (intent === "reindex") {
    // Only crawled sources can be fetched again; the rest are counted.
    let done = 0;
    for (const id of ids) {
      const { error } = await client.rpc("request_knowledge_reindex", {
        p_source_id: id,
      });
      if (!error) done += 1;
    }
    revalidatePath("/app/knowledge");
    redirect(back(to, `bulk=reindexed&n=${done}&skipped=${ids.length - done}`));
  }

  if (intent !== "delete") fail("INVALID_ACTION", to);
  if (formData.get("confirmDelete") !== "on") fail("DELETE_NOT_CONFIRMED", to);
  const { data, error } = await client.rpc("delete_knowledge_sources", {
    p_organization_id: organizationId,
    p_source_ids: ids,
  });
  if (error)
    fail(
      error.message === "knowledge_source_in_use"
        ? "SOURCE_IN_USE"
        : "DELETE_FAILED",
      to,
    );
  const result = (data ?? {}) as { deleted?: number; storage_paths?: string[] };
  // Stored originals go too; a file that is already gone is not an error.
  if (result.storage_paths?.length)
    await createAdminClient()
      .storage.from("knowledge-sources")
      .remove(result.storage_paths);
  revalidatePath("/app/knowledge");
  redirect(back(to, `bulk=deleted&n=${result.deleted ?? 0}`));
}

export type OptimizerHit = {
  sourceId: string;
  title: string;
  url: string | null;
  snippet: string;
};

export type OptimizerState = {
  status: "idle" | "done" | "error";
  message: string;
  hits: OptimizerHit[];
  /** True when no embedding provider was available: keyword match only. */
  keywordOnly: boolean;
};

/**
 * ChatLab's optimizer: which approved sources the assistant would read for a
 * message. The same retrieval as the widget runs; nothing is answered or saved.
 */
export async function optimizerAction(
  _state: OptimizerState,
  formData: FormData,
): Promise<OptimizerState> {
  const context = await requireAuthorization("agent:preview");
  const organizationId = context.activeMembership.organization_id;
  const siteId = String(formData.get("siteId") ?? "");
  const message = String(formData.get("message") ?? "").trim();
  const empty = { hits: [], keywordOnly: false };
  if (!UUID.test(siteId))
    return { status: "error", message: "Bir site seçin.", ...empty };
  if (message.length < 2 || message.length > 500)
    return {
      status: "error",
      message: "2–500 karakterlik bir ziyaretçi mesajı yazın.",
      ...empty,
    };
  let embedding: number[] | null = null;
  try {
    [embedding = null] = (await createEmbeddingProvider().embed([message])) as [
      number[]?,
    ];
  } catch {
    embedding = null;
  }
  const client = await createClient();
  const { data, error } = await client.rpc("retrieve_approved_knowledge", {
    p_organization_id: organizationId,
    p_site_id: siteId,
    p_query_text: message,
    ...(embedding ? { p_query_embedding: `[${embedding.join(",")}]` } : {}),
    p_match_count: 8,
    p_rrf_k: 50,
  });
  if (error)
    return {
      status: "error",
      message: "Kaynaklar şu an aranamadı. Biraz sonra tekrar deneyin.",
      ...empty,
    };
  const seen = new Set<string>();
  const hits = (data ?? [])
    .filter((row) => !seen.has(row.chunk_id) && seen.add(row.chunk_id))
    .map((row) => ({
      sourceId: row.source_id,
      title: row.source_title,
      url: row.source_url,
      snippet:
        row.snippet.length > 280
          ? `${row.snippet.slice(0, 279)}…`
          : row.snippet,
    }));
  return {
    status: "done",
    message: hits.length
      ? `${hits.length} parça bulundu.`
      : "Onaylı ve güncel kaynaklarda eşleşme yok; asistan bu soruya kaynak gösteremez.",
    hits,
    keywordOnly: !embedding,
  };
}

/**
 * ChatLab's "correct this answer": the visitor message the answer replied to
 * and the member's correct answer become an FAQ source, linked to the answer.
 * It is published only after the usual approval.
 */
export async function correctAnswerAction(formData: FormData) {
  const context = await requireAuthorization("knowledge:manage");
  const organizationId = context.activeMembership.organization_id;
  const messageId = String(formData.get("messageId") ?? "");
  const answer = String(formData.get("answer") ?? "");
  const to = await returnTo(formData, organizationId, "corrections");
  if (!UUID.test(messageId)) fail("CORRECTION_MESSAGE_NOT_FOUND", to);
  const client = await createClient();
  const { data: message } = await client
    .from("messages")
    .select("id, organization_id, reply_to, role, conversations(site_id)")
    .eq("id", messageId)
    .eq("role", "assistant")
    .maybeSingle();
  const siteId = message?.conversations?.site_id;
  if (!message?.reply_to || !siteId)
    return fail("CORRECTION_MESSAGE_NOT_FOUND", to);
  const { data: question } = await client
    .from("messages")
    .select("body")
    .eq("id", message.reply_to)
    .maybeSingle();
  if (!question) return fail("CORRECTION_MESSAGE_NOT_FOUND", to);
  const qa = qaSource(question.body, answer);
  if ("error" in qa) return fail(qa.error, to);
  const contentHash = sha256(qa.text);
  const { data, error } = await client.rpc("enqueue_knowledge_source", {
    p_organization_id: message.organization_id,
    p_site_id: siteId,
    p_source_type: "faq",
    p_name: qa.name,
    p_source_key: canonicalSourceKey(`faq:${contentHash}`),
    p_content_sha256: contentHash,
    p_max_attempts: 3,
    p_input_text: qa.text,
  });
  const queued = data?.[0];
  if (error || !queued) return fail("SOURCE_ENQUEUE_FAILED", to);
  const { error: linkError } = await client.rpc("record_knowledge_correction", {
    p_message_id: messageId,
    p_source_id: queued.source_id,
  });
  if (linkError) return fail("CORRECTION_FAILED", to);
  revalidatePath("/app/knowledge");
  redirect(`/app/knowledge?site=${siteId}&tab=corrections&corrected=1`);
}
