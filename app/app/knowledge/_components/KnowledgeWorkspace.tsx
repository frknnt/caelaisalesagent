import Link from "next/link";
import type { ReactNode } from "react";
import {
  CircleHelp,
  Database,
  FileText,
  Files,
  Lightbulb,
  Link2,
  PencilLine,
  Plus,
  RefreshCw,
  Search,
  Store,
} from "lucide-react";

import { SubmitButton } from "@/components/forms/SubmitButton";
import { isFreshSource } from "@/lib/knowledge/freshness";
import {
  QA_ANSWER_MAX,
  QA_QUESTION_MAX,
  knowledgeTabs,
  pageSizes,
  paginate,
  trainingFailure,
  trainingTime,
  type KnowledgeTab,
  type PageSize,
} from "@/lib/knowledge/panel";
import { cn } from "@/lib/cn";
import {
  addKnowledgeSource,
  bulkKnowledgeAction,
  reindexKnowledgeSource,
  retryKnowledgeJob,
  setKnowledgeSourceLifecycle,
} from "../actions";
import { Optimizer } from "./Optimizer";
import { IngestionRefresh } from "./IngestionRefresh";
import { SelectionToolbar } from "./SelectionToolbar";

export type KnowledgeSourceRow = {
  id: string;
  site_id: string;
  name: string;
  canonical_url: string | null;
  source_type: string;
  status: string;
  progress: number;
  latest_error_code: string | null;
  updated_at: string;
  publication_status: string;
  freshness_checked_at: string | null;
  fresh_until: string | null;
};

export type KnowledgeJobRow = {
  id: string;
  source_id: string;
  status: string;
  attempt_count: number;
  max_attempts: number;
  last_error_code: string | null;
  created_at: string;
  finished_at: string | null;
  next_attempt_at: string | null;
};

export type KnowledgeSizeRow = {
  source_id: string;
  character_count: number;
  chunk_count: number;
};

const icons: Record<KnowledgeTab, typeof Link2> = {
  links: Link2,
  files: Files,
  qa: CircleHelp,
  text: FileText,
  corrections: PencilLine,
  catalog: Store,
  optimizer: Lightbulb,
};

const statusLabels: Record<string, string> = {
  pending: "Bekliyor",
  processing: "İşleniyor",
  ready: "Eğitim tamamlandı",
  failed: "Başarısız",
};
const publicationLabels: Record<string, string> = {
  draft: "Taslak",
  approved: "Yayında",
  disabled: "Devre dışı",
};
const sourceTypeLabels: Record<string, string> = {
  site: "Web sitesi",
  url: "Bağlantı",
  manual: "Metin",
  faq: "Soru-cevap",
  file: "Dosya",
};
const statusTone: Record<string, string> = {
  pending: "bg-amber-50 text-amber-900",
  processing: "bg-blue-50 text-blue-900",
  ready: "bg-mint-soft text-mint-ink",
  failed: "bg-rose-soft text-rose-ink",
};

const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("tr-TR", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "Henüz yok";

const formTitles: Partial<Record<KnowledgeTab, string>> = {
  links: "Web sitesi veya bağlantı ekle",
  files: "Dosya yükle",
  qa: "Soru-cevap ekle",
  text: "Metin ekle",
};

export function KnowledgeWorkspace({
  sites,
  activeSiteId,
  now,
  sources,
  jobs,
  sizes,
  tab,
  query,
  status,
  per,
  page,
  canManage,
  canPreview,
  corrections,
  catalog,
  correctionCount,
}: {
  sites: Array<{ id: string; name: string }>;
  activeSiteId: string;
  now: number;
  sources: KnowledgeSourceRow[];
  jobs: KnowledgeJobRow[];
  sizes: KnowledgeSizeRow[];
  tab: KnowledgeTab;
  query: string;
  status: string;
  per: PageSize;
  page: number;
  canManage: boolean;
  canPreview: boolean;
  /** The Düzeltmeler and E-ticaret kataloğu panels, built by the page. */
  corrections?: ReactNode;
  catalog?: ReactNode;
  correctionCount: number;
}) {
  const tabInfo = knowledgeTabs.find((item) => item.key === tab)!;
  // The query returns newest first. A second version must never retry the old job.
  const latestJob = new Map<string, KnowledgeJobRow>();
  for (const job of jobs)
    if (!latestJob.has(job.source_id)) latestJob.set(job.source_id, job);
  const sizeOf = new Map(sizes.map((size) => [size.source_id, size]));
  const sourceCounts = new Map(
    knowledgeTabs.map((item) => [
      item.key,
      item.key === "corrections"
        ? correctionCount
        : sources.filter((source) =>
            (item.types as readonly string[]).includes(source.source_type),
          ).length,
    ]),
  );
  const typeSources = sources.filter((source) =>
    (tabInfo.types as readonly string[]).includes(source.source_type),
  );
  const normalizedQuery = query.toLocaleLowerCase("tr-TR");
  const filtered = typeSources.filter((source) => {
    const matchesQuery =
      !normalizedQuery ||
      `${source.name} ${source.canonical_url ?? ""}`
        .toLocaleLowerCase("tr-TR")
        .includes(normalizedQuery);
    const matchesStatus =
      status === "all" ||
      source.status === status ||
      source.publication_status === status;
    return matchesQuery && matchesStatus;
  });
  const shown = paginate(filtered, per, page);
  const totalCharacters = sizes.reduce(
    (total, item) => total + item.character_count,
    0,
  );
  const approved = sources.filter(
    (source) => source.publication_status === "approved",
  ).length;

  const href = (
    next: Partial<{
      tab: KnowledgeTab;
      q: string;
      status: string;
      per: PageSize;
      page: number;
    }>,
  ) => {
    const value = { tab, q: query, status, per, page, ...next };
    const params = new URLSearchParams({ site: activeSiteId, tab: value.tab });
    if (value.q) params.set("q", value.q);
    if (value.status !== "all") params.set("status", value.status);
    if (value.per !== pageSizes[0]) params.set("per", String(value.per));
    if (value.page > 1) params.set("page", String(value.page));
    return `/app/knowledge?${params}`;
  };

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside aria-label="Eğitim seçenekleri" className="min-w-0 space-y-5">
        <nav aria-label="Eğitim türleri">
          <ul className="flex gap-2 overflow-x-auto pb-2 lg:grid lg:overflow-visible lg:pb-0">
            {knowledgeTabs
              .filter((item) => item.key !== "optimizer")
              .map((item) => {
                const Icon = icons[item.key];
                const active = item.key === tab;
                return (
                  <li key={item.key} className="shrink-0 lg:shrink">
                    <Link
                      href={href({
                        tab: item.key,
                        q: "",
                        status: "all",
                        page: 1,
                      })}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "focus-ring flex min-h-11 items-center gap-3 rounded-xl px-4 text-sm font-semibold transition-colors lg:w-full",
                        active
                          ? "bg-night text-white"
                          : "bg-mist text-ink hover:bg-fog",
                      )}
                    >
                      <Icon aria-hidden="true" className="size-4 shrink-0" />
                      <span>{item.label}</span>
                      {item.key === "catalog" ? null : (
                        <span
                          className={cn(
                            "ml-auto text-xs",
                            active ? "text-white/70" : "text-body",
                          )}
                        >
                          {sourceCounts.get(item.key) ?? 0}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
          </ul>
        </nav>

        {canPreview ? (
          <Link
            href={href({ tab: "optimizer", q: "", status: "all", page: 1 })}
            className={cn(
              "focus-ring inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold",
              tab === "optimizer"
                ? "bg-cael text-white"
                : "bg-night text-white",
            )}
          >
            <Lightbulb aria-hidden="true" className="size-4" />
            Bilgi tabanı optimizasyonu
          </Link>
        ) : null}

        <section
          className="border-line rounded-[1.25rem] border bg-paper p-5"
          aria-labelledby="usage-title"
        >
          <div className="flex items-center gap-3">
            <span className="bg-cael-soft text-cael-ink grid size-10 place-items-center rounded-xl">
              <Database aria-hidden="true" className="size-5" />
            </span>
            <h2 id="usage-title" className="font-semibold">
              Eğitim özeti
            </h2>
          </div>
          <dl className="mt-5 grid gap-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-body">Eğitim boyutu</dt>
              <dd className="font-semibold tabular-nums">
                {new Intl.NumberFormat("tr-TR").format(totalCharacters)}{" "}
                karakter
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-body">Toplam kaynak</dt>
              <dd className="font-semibold tabular-nums">{sources.length}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-body">Yayındaki kaynak</dt>
              <dd className="font-semibold tabular-nums">{approved}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-body">Bağlantılar</dt>
              <dd className="font-semibold tabular-nums">
                {sourceCounts.get("links") ?? 0}
              </dd>
            </div>
          </dl>
        </section>
      </aside>

      <div className="min-w-0">
        {tab === "corrections" ? (
          corrections
        ) : tab === "catalog" ? (
          catalog
        ) : tab === "optimizer" ? (
          canPreview ? (
            <Optimizer sites={sites} defaultSite={activeSiteId} />
          ) : null
        ) : (
          <>
            {canManage ? (
              <details className="group border-line rounded-[1.25rem] border bg-paper">
                <summary className="focus-ring flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-[1.25rem] px-5 font-semibold [&::-webkit-details-marker]:hidden">
                  <span className="bg-night grid size-9 place-items-center rounded-full text-white">
                    <Plus aria-hidden="true" className="size-4" />
                  </span>
                  Yeni eğitim ekle
                  <span className="text-body ml-auto text-sm font-normal">
                    {formTitles[tab]}
                  </span>
                </summary>
                <div className="border-line border-t p-5">
                  <SourceForm
                    tab={tab}
                    defaultSite={activeSiteId}
                    sites={sites}
                  />
                </div>
              </details>
            ) : null}

            <section
              className="border-line mt-5 overflow-hidden rounded-[1.25rem] border bg-paper"
              aria-labelledby="source-list-title"
            >
              <div className="border-line flex flex-wrap items-center justify-between gap-3 border-b p-4 sm:p-5">
                <div>
                  <h2 id="source-list-title" className="font-semibold">
                    {tabInfo.label} ({filtered.length}/{typeSources.length})
                  </h2>
                  <p className="text-body mt-1 text-xs">
                    En son güncellenen kaynaklar önce gösterilir.
                  </p>
                </div>
                <form
                  method="get"
                  className="flex min-w-0 flex-1 basis-full flex-wrap gap-2 xl:basis-96 xl:justify-end"
                >
                  <input type="hidden" name="site" value={activeSiteId} />
                  <input type="hidden" name="tab" value={tab} />
                  <label className="relative min-w-52 flex-1 sm:max-w-xs">
                    <span className="sr-only">Kaynaklarda ara</span>
                    <Search
                      aria-hidden="true"
                      className="text-body pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                    />
                    <input
                      type="search"
                      name="q"
                      defaultValue={query}
                      placeholder="Kaynaklarda ara"
                      className="focus-ring border-line min-h-11 w-full rounded-xl border bg-paper pr-3 pl-10 text-sm"
                    />
                  </label>
                  <select
                    name="status"
                    defaultValue={status}
                    aria-label="Duruma göre filtrele"
                    className="focus-ring border-line min-h-11 rounded-xl border bg-paper px-3 text-sm"
                  >
                    <option value="all">Tüm durumlar</option>
                    <option value="ready">Eğitim tamamlandı</option>
                    <option value="processing">İşleniyor</option>
                    <option value="pending">Bekliyor</option>
                    <option value="failed">Başarısız</option>
                    <option value="approved">Yayında</option>
                    <option value="disabled">Devre dışı</option>
                  </select>
                  <select
                    name="per"
                    defaultValue={per}
                    aria-label="Sayfa başına kaynak"
                    className="focus-ring border-line min-h-11 rounded-xl border bg-paper px-3 text-sm"
                  >
                    {pageSizes.map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="focus-ring min-h-11 rounded-full bg-night px-4 text-sm font-semibold text-white"
                  >
                    Uygula
                  </button>
                  <Link
                    href={href({ q: "", status: "all", page: 1 })}
                    aria-label="Filtreleri yenile"
                    className="focus-ring border-line grid size-11 place-items-center rounded-full border"
                  >
                    <RefreshCw aria-hidden="true" className="size-4" />
                  </Link>
                </form>
              </div>

              {canManage && shown.items.length ? (
                <form
                  id="bulk-form"
                  action={bulkKnowledgeAction}
                  className="border-line flex border-b bg-mist/60 p-3 sm:px-5"
                >
                  <input type="hidden" name="tab" value={tab} />
                  <input type="hidden" name="site" value={activeSiteId} />
                  <SelectionToolbar formId="bulk-form" />
                </form>
              ) : null}

              {!shown.items.length ? (
                <div className="p-8 text-center sm:p-12">
                  <Search
                    aria-hidden="true"
                    className="text-body mx-auto size-6"
                  />
                  <h3 className="mt-3 font-semibold">
                    {typeSources.length
                      ? "Filtreye uygun kaynak yok"
                      : "Henüz eğitim eklenmedi"}
                  </h3>
                  <p className="text-body mx-auto mt-2 max-w-md text-sm">
                    {typeSources.length
                      ? "Arama kelimesini veya durum filtresini değiştirin."
                      : `${tabInfo.label} türünde ilk kaynağınızı yukarıdaki alandan ekleyin.`}
                  </p>
                  {typeSources.length ? (
                    <Link
                      href={href({ q: "", status: "all", page: 1 })}
                      className="focus-ring mt-4 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                    >
                      Filtreleri temizle
                    </Link>
                  ) : null}
                </div>
              ) : (
                <ul className="divide-line divide-y">
                  {shown.items.some(
                    (source) =>
                      source.status === "pending" ||
                      source.status === "processing",
                  ) ? (
                    <IngestionRefresh />
                  ) : null}
                  {shown.items.map((source) => {
                    const job = latestJob.get(source.id);
                    const active =
                      source.status === "pending" ||
                      source.status === "processing";
                    const duration =
                      job && trainingTime(job.created_at, job.finished_at, now);
                    const code =
                      source.latest_error_code ?? job?.last_error_code;
                    const reason = code && trainingFailure(code);
                    const size = sizeOf.get(source.id);
                    const fresh = isFreshSource(
                      source.status,
                      source.fresh_until,
                      now,
                    );
                    return (
                      <li
                        key={source.id}
                        className="grid gap-4 p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center sm:p-5"
                      >
                        {canManage ? (
                          <input
                            type="checkbox"
                            name="sourceId"
                            value={source.id}
                            form="bulk-form"
                            aria-label={`${source.name} seç`}
                            className="accent-ink size-4"
                          />
                        ) : (
                          <span />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="min-w-0 font-semibold break-words">
                              {source.name}
                            </h3>
                            <span
                              aria-live="polite"
                              className={cn(
                                "rounded-full px-2.5 py-1 text-xs font-semibold",
                                statusTone[source.status] ??
                                  "bg-mist text-body",
                              )}
                            >
                              {statusLabels[source.status] ?? source.status}
                              {source.status === "failed" && reason
                                ? ": " + reason
                                : ""}
                            </span>
                            <span className="bg-mist text-body rounded-full px-2.5 py-1 text-xs font-semibold">
                              {publicationLabels[source.publication_status] ??
                                source.publication_status}
                            </span>
                            {fresh ? (
                              <span className="text-body text-xs">Güncel</span>
                            ) : source.status === "ready" ? (
                              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">
                                Güncelliğini yitirdi
                              </span>
                            ) : null}
                          </div>
                          {source.canonical_url ? (
                            <a
                              href={source.canonical_url}
                              target="_blank"
                              rel="noreferrer"
                              className="focus-ring text-link mt-1 block truncate text-sm"
                            >
                              {source.canonical_url}
                            </a>
                          ) : null}
                          <p className="text-body mt-2 text-xs">
                            {sourceTypeLabels[source.source_type] ??
                              source.source_type}{" "}
                            ·{" "}
                            {active
                              ? `%${source.progress} işlendi`
                              : size
                                ? `${new Intl.NumberFormat("tr-TR").format(size.character_count)} karakter · ${size.chunk_count} parça`
                                : `%${source.progress} işlendi`}{" "}
                            {duration
                              ? `· ${active ? "Geçen süre" : "Toplam süre"} ${duration} `
                              : null}
                            · Son güncelleme {formatDate(source.updated_at)}
                          </p>
                          {active &&
                          job?.next_attempt_at &&
                          Date.parse(job.next_attempt_at) > now ? (
                            <p className="text-body mt-2 text-xs">
                              {reason ? reason + ". " : ""}Sonraki deneme{" "}
                              {formatDate(job.next_attempt_at)}
                            </p>
                          ) : source.status === "failed" && reason ? (
                            <p className="text-body mt-2 text-xs">
                              Sağlayıcı ayarlarını kontrol ettikten sonra
                              yeniden deneyin.
                            </p>
                          ) : code && source.status !== "ready" ? (
                            <p className="text-rose-ink mt-2 text-xs">
                              Hata: {code}
                            </p>
                          ) : null}
                        </div>
                        {canManage ? (
                          <div className="flex flex-wrap gap-2 sm:max-w-72 sm:justify-end">
                            {source.status === "failed" && job ? (
                              <form action={retryKnowledgeJob}>
                                <input type="hidden" name="tab" value={tab} />
                                <input
                                  type="hidden"
                                  name="site"
                                  value={activeSiteId}
                                />
                                <input
                                  type="hidden"
                                  name="jobId"
                                  value={job.id}
                                />
                                <SubmitButton
                                  label="Yeniden dene"
                                  pendingLabel="Ekleniyor…"
                                  className="rounded-full"
                                />
                              </form>
                            ) : null}
                            {source.status === "ready" &&
                            source.publication_status !== "approved" &&
                            fresh ? (
                              <LifecycleForm
                                site={activeSiteId}
                                tab={tab}
                                sourceId={source.id}
                                status="approved"
                                label="Yayınla"
                              />
                            ) : null}
                            {source.publication_status === "approved" ? (
                              <LifecycleForm
                                site={activeSiteId}
                                tab={tab}
                                sourceId={source.id}
                                status="disabled"
                                label="Devre dışı bırak"
                              />
                            ) : null}
                            {source.publication_status === "disabled" ? (
                              <LifecycleForm
                                site={activeSiteId}
                                tab={tab}
                                sourceId={source.id}
                                status="draft"
                                label="Taslağa taşı"
                              />
                            ) : null}
                            {source.status === "ready" &&
                            ["site", "url"].includes(source.source_type) ? (
                              <form action={reindexKnowledgeSource}>
                                <input type="hidden" name="tab" value={tab} />
                                <input
                                  type="hidden"
                                  name="site"
                                  value={activeSiteId}
                                />
                                <input
                                  type="hidden"
                                  name="sourceId"
                                  value={source.id}
                                />
                                <SubmitButton
                                  label="Yeniden eğit"
                                  pendingLabel="Ekleniyor…"
                                  className="rounded-full bg-amber-400 text-black hover:bg-amber-300"
                                />
                              </form>
                            ) : null}
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}

              {shown.pages > 1 ? (
                <nav
                  aria-label="Kaynak sayfaları"
                  className="border-line flex items-center justify-center gap-4 border-t p-4 text-sm"
                >
                  {shown.page > 1 ? (
                    <Link
                      href={href({ page: shown.page - 1 })}
                      className="focus-ring min-h-10 rounded-full border border-line px-4 py-2 font-semibold"
                    >
                      Önceki
                    </Link>
                  ) : (
                    <span />
                  )}
                  <span className="text-body">
                    {shown.page} / {shown.pages}
                  </span>
                  {shown.page < shown.pages ? (
                    <Link
                      href={href({ page: shown.page + 1 })}
                      className="focus-ring min-h-10 rounded-full border border-line px-4 py-2 font-semibold"
                    >
                      Sonraki
                    </Link>
                  ) : (
                    <span />
                  )}
                </nav>
              ) : null}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function LifecycleForm({
  tab,
  site,
  sourceId,
  status,
  label,
}: {
  tab: KnowledgeTab;
  site: string;
  sourceId: string;
  status: "draft" | "approved" | "disabled";
  label: string;
}) {
  return (
    <form action={setKnowledgeSourceLifecycle}>
      <input type="hidden" name="tab" value={tab} />
      <input type="hidden" name="site" value={site} />
      <input type="hidden" name="sourceId" value={sourceId} />
      <input type="hidden" name="publicationStatus" value={status} />
      <SubmitButton
        label={label}
        pendingLabel="Kaydediliyor…"
        className="rounded-full"
      />
    </form>
  );
}

function SourceForm({
  tab,
  sites,
  defaultSite,
}: {
  tab: KnowledgeTab;
  sites: Array<{ id: string; name: string }>;
  defaultSite: string;
}) {
  const inputClass =
    "focus-ring border-line mt-2 min-h-11 w-full rounded-xl border bg-paper px-4 py-3 text-sm";
  const title = formTitles[tab];
  if (!title) return null;
  return (
    <form action={addKnowledgeSource} className="grid gap-4 sm:grid-cols-2">
      <h3 className="sr-only">{title}</h3>
      <input type="hidden" name="tab" value={tab} />
      <label className="text-sm font-semibold">
        Site
        <select
          className={inputClass}
          name="siteId"
          defaultValue={defaultSite}
          required
        >
          {sites.map((site) => (
            <option key={site.id} value={site.id}>
              {site.name}
            </option>
          ))}
        </select>
      </label>
      {tab !== "qa" ? (
        <label className="text-sm font-semibold">
          Kaynak adı
          <input
            className={inputClass}
            name="name"
            minLength={2}
            maxLength={160}
            required
          />
        </label>
      ) : null}
      {tab === "links" ? (
        <>
          <label className="text-sm font-semibold">
            Kaynak türü
            <select
              className={inputClass}
              name="sourceType"
              defaultValue="site"
            >
              <option value="site">Web sitesi</option>
              <option value="url">Tek bağlantı</option>
            </select>
          </label>
          <label className="text-sm font-semibold">
            HTTPS adresi
            <input
              className={inputClass}
              name="url"
              type="url"
              pattern="https://.*"
              required
            />
          </label>
        </>
      ) : null}
      {tab === "text" ? (
        <>
          <input type="hidden" name="sourceType" value="manual" />
          <label className="text-sm font-semibold sm:col-span-2">
            İçerik
            <textarea
              className={`${inputClass} min-h-36 resize-y`}
              name="text"
              maxLength={1048576}
              required
            />
          </label>
        </>
      ) : null}
      {tab === "qa" ? (
        <>
          <input type="hidden" name="sourceType" value="faq" />
          <label className="text-sm font-semibold sm:col-span-2">
            Soru
            <input
              className={inputClass}
              name="question"
              minLength={2}
              maxLength={QA_QUESTION_MAX}
              required
            />
          </label>
          <label className="text-sm font-semibold sm:col-span-2">
            Cevap
            <textarea
              className={`${inputClass} min-h-32 resize-y`}
              name="answer"
              maxLength={QA_ANSWER_MAX}
              required
            />
          </label>
        </>
      ) : null}
      {tab === "files" ? (
        <>
          <input type="hidden" name="sourceType" value="file" />
          <label className="text-sm font-semibold sm:col-span-2">
            PDF, DOCX, TXT, CSV veya XLSX
            <input
              className={inputClass}
              name="file"
              type="file"
              accept=".pdf,.docx,.txt,.csv,.xlsx"
              required
            />
          </label>
        </>
      ) : null}
      <div className="sm:col-span-2">
        <SubmitButton
          label="Eğitime ekle"
          pendingLabel="Doğrulanıyor…"
          className="rounded-full"
        />
      </div>
    </form>
  );
}
