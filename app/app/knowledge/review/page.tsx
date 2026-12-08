import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/layout/PageContainer";
import { AuthorizationError, requireAuthorization } from "@/lib/auth/guard";
import { hasPermission } from "@/lib/auth/permissions";
import {
  loadKnowledgeReviewData,
  type KnowledgeReview,
  type ReviewSource,
} from "@/lib/knowledge/review-repository";
import type { Contradiction } from "@/lib/knowledge/conflicts";
import { createClient } from "@/lib/supabase/server";

import {
  approveKnowledgeChange,
  rejectKnowledgeChange,
  requestApprovedRecrawl,
  rollbackKnowledgeChange,
  setKnowledgeFreshness,
} from "./actions";

export const metadata: Metadata = {
  title: "Bilgi inceleme",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const button =
  "focus-ring min-h-11 rounded-full border border-black px-4 text-sm font-semibold";
const primary =
  "focus-ring min-h-11 rounded-full bg-black px-5 text-sm font-semibold text-white";
const input =
  "focus-ring border-line mt-2 min-h-11 w-full rounded-lg border bg-white px-3 py-2";
const HIGH = new Set(["price_changed", "page_removed", "pii_detected"]);

const notices: Record<string, { tone: "ok" | "error"; text: string }> = {
  approved: {
    tone: "ok",
    text: "Değişiklik onaylandı. İncelenen sürüm artık ziyaretçilere yanıt veriyor.",
  },
  rejected: {
    tone: "ok",
    text: "Değişiklik reddedildi. Ziyaretçiler onaylanmış sürümü görmeye devam ediyor.",
  },
  rolled_back: {
    tone: "ok",
    text: "Daha önce onaylanan sürüme geri dönüldü.",
  },
  schedule_saved: { tone: "ok", text: "Güncellik takvimi kaydedildi." },
  recrawl_queued: {
    tone: "ok",
    text: "Yeniden tarama kuyruğa alındı. Yeni içerik burada inceleme bekleyecek.",
  },
  recrawl_failed: {
    tone: "error",
    text: "Yeniden tarama kuyruğa alınamadı (bir görev zaten çalışıyor olabilir).",
  },
  knowledge_risk_unacknowledged: {
    tone: "error",
    text: "Onaylamadan önce her riski kabul edin.",
  },
  knowledge_high_risk_requires_admin: {
    tone: "error",
    text: "Fiyat, kaldırma ve kişisel veri değişiklikleri için sahip veya yönetici gerekir.",
  },
  knowledge_note_required: {
    tone: "error",
    text: "3–500 karakterlik kısa bir not yazın.",
  },
  knowledge_source_disabled: {
    tone: "error",
    text: "Kaynak devre dışı. Bu değişikliği reddedin veya önce kaynağı yeniden onaylayın.",
  },
  knowledge_review_stale: {
    tone: "error",
    text: "Bu incelemeden sonra onaylı sürüm değişti; sayfayı yenileyin.",
  },
  knowledge_candidate_stale: {
    tone: "error",
    text: "Alınan içerik güncellik süresinden eski. Önce yeniden tarayın.",
  },
  knowledge_rollback_unavailable: {
    tone: "error",
    text: "Bu değişiklik artık geri alınamaz.",
  },
  knowledge_freshness_invalid: {
    tone: "error",
    text: "1 saat ile 365 gün arasında bir süre seçin.",
  },
  knowledge_permission_denied: {
    tone: "error",
    text: "Bu değişiklik için yetkiniz yok.",
  },
  invalid_input: { tone: "error", text: "İstek geçersiz." },
  action_failed: {
    tone: "error",
    text: "İşlem başarısız oldu. Ziyaretçiler için hiçbir şey değişmedi.",
  },
};

const schedules = [
  { hours: 24, label: "Günlük" },
  { hours: 168, label: "Haftalık" },
  { hours: 720, label: "Aylık" },
];

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});
const date = (value: string | null) =>
  value ? dateFormat.format(new Date(value)) : "—";

const labels: Record<string, string> = {
  pending: "Bekliyor",
  approved: "Onaylandı",
  rejected: "Reddedildi",
  draft: "Taslak",
  disabled: "Devre dışı",
  ready: "Hazır",
  rolled_back: "Geri alındı",
  price_changed: "Fiyat değişikliği",
  page_removed: "Sayfa kaldırıldı",
  pii_detected: "Kişisel veri algılandı",
  content_changed: "İçerik değişti",
  source_removed: "Kaynak kaldırıldı",
  site: "Site",
  url: "Adres",
  file: "Dosya",
  stale: "Güncel değil",
  expiring: "Süresi dolmak üzere",
  awaiting_review: "İnceleme bekliyor",
  failed: "Başarısız",
  percentage: "Yüzde",
  duration: "Süre",
  price: "Fiyat",
};
const label = (code: string) => labels[code] ?? code.replaceAll("_", " ");

export default async function KnowledgeReviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let context;
  try {
    context = await requireAuthorization();
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401)
      redirect("/login?next=/app/knowledge/review");
    throw error;
  }
  const params = await searchParams;
  const organizationId = context.activeMembership.organization_id;
  const role = context.activeMembership.role;
  const canManage = hasPermission(role, "knowledge:manage");
  const canApproveHighRisk = role === "owner" || role === "admin";
  const client = await createClient();
  const sites = await client
    .from("sites")
    .select("id,name")
    .eq("organization_id", organizationId)
    .order("name");
  if (sites.error) throw sites.error;
  const requested = typeof params.site === "string" ? params.site : "";
  const site =
    sites.data.find((item) => item.id === requested) ?? sites.data[0] ?? null;
  const notice =
    typeof params.notice === "string" ? notices[params.notice] : undefined;

  if (!site)
    return (
      <PageContainer width="wide" className="pt-8 pb-16 sm:pt-12">
        <h1 className="display-md">Bilgi inceleme</h1>
        <p className="text-body mt-4">
          Bilgileri incelemek için bir site oluşturun.
        </p>
      </PageContainer>
    );

  const data = await loadKnowledgeReviewData(client, organizationId, site.id);
  const { report } = data;
  const pending = data.reviews.filter((review) => review.status === "pending");
  const history = data.reviews.filter((review) => review.status !== "pending");

  return (
    <PageContainer width="wide" className="space-y-10 pt-8 pb-16 sm:pt-12">
      <header className="border-line flex flex-wrap items-end justify-between gap-4 border-b pb-6">
        <div>
          <p className="text-label text-muted">Bilgi kalitesi</p>
          <h1 className="display-md mt-2 font-normal">Bilgi inceleme</h1>
          <p className="text-body mt-3 max-w-2xl">
            Yeniden taranan içerik kendiliğinden ziyaretçilere ulaşmaz. Her
            değişiklik, etkisiyle birlikte bir kişi onaylayana kadar burada
            bekler ve her onay geri alınabilir.
          </p>
          {sites.data.length > 1 ? (
            <nav aria-label="Siteler" className="mt-4 flex flex-wrap gap-2">
              {sites.data.map((item) => (
                <Link
                  key={item.id}
                  href={`/app/knowledge/review?site=${item.id}`}
                  aria-current={item.id === site.id ? "page" : undefined}
                  className="focus-ring border-line inline-flex min-h-11 items-center rounded-full border px-4 text-sm aria-[current=page]:font-semibold"
                >
                  {item.name}
                </Link>
              ))}
            </nav>
          ) : null}
        </div>
        <Link className="focus-ring text-link" href="/app/knowledge">
          Bilgi kaynakları
        </Link>
      </header>

      {notice ? (
        <p
          role={notice.tone === "error" ? "alert" : "status"}
          className={`rounded-card border p-4 text-sm ${
            notice.tone === "error"
              ? "border-red-300 bg-red-50"
              : "border-emerald-300 bg-emerald-50"
          }`}
        >
          {notice.text}
        </p>
      ) : null}

      <section aria-labelledby="gaps-heading" className="space-y-4">
        <h2 id="gaps-heading" className="display-sm font-normal">
          Bilgi boşlukları
        </h2>
        <dl className="grid gap-3 sm:grid-cols-4">
          {[
            ["Yanıtsız sorular (30 gün)", report.unansweredTotal],
            ["Fiyat çelişkileri", report.priceConflicts.length],
            ["Tutarsızlıklar", report.contradictions.length],
            ["Ziyaretçileri yanıtlayan kaynaklar", report.servedSources],
          ].map(([term, value]) => (
            <div key={term} className="border-line bg-paper border p-4">
              <dt className="text-muted text-sm">{term}</dt>
              <dd className="mt-1 text-2xl font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="grid gap-4 lg:grid-cols-2">
          <section
            aria-labelledby="topics-heading"
            className="border-line border p-5"
          >
            <h3 id="topics-heading" className="text-lg font-medium">
              Yanıtsız konular
            </h3>
            {report.unansweredTopics.length ? (
              <ul className="mt-3 space-y-3">
                {report.unansweredTopics.map((topic) => (
                  <li key={topic.label} className="text-sm">
                    <p className="font-semibold">
                      {topic.label} · {topic.count} soru
                    </p>
                    {topic.examples.map((example) => (
                      <p key={example} className="text-muted mt-1">
                        “{example}”
                      </p>
                    ))}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted mt-3 text-sm">
                Son 30 günde yanıtsız soru yok.
              </p>
            )}
          </section>
          <section
            aria-labelledby="conflicts-heading"
            className="border-line border p-5"
          >
            <h3 id="conflicts-heading" className="text-lg font-medium">
              Yayındaki kaynaklar arasındaki çelişkiler
            </h3>
            {report.priceConflicts.length || report.contradictions.length ? (
              <ul className="mt-3 space-y-3">
                {[...report.priceConflicts, ...report.contradictions].map(
                  (item) => (
                    <ConflictItem
                      key={`${item.kind}-${item.sides.map((side) => side.sourceId + side.display).join("-")}`}
                      item={item}
                    />
                  ),
                )}
              </ul>
            ) : (
              <p className="text-muted mt-3 text-sm">
                Çelişen fiyat, yüzde veya süre yok.
              </p>
            )}
            {report.priceConflicts.length ? (
              <p role="note" className="mt-3 text-sm">
                Fiyatlar çelişirken temsilci fiyat belirtmez ve insan desteği
                önerir. Kaynaklardan birini düzeltin veya devre dışı bırakın.
              </p>
            ) : null}
          </section>
        </div>
      </section>

      <section aria-labelledby="pending-heading" className="space-y-4">
        <h2 id="pending-heading" className="display-sm font-normal">
          İnceleme bekleyen değişiklikler
        </h2>
        {pending.length ? (
          pending.map((review) => (
            <ReviewCard
              key={review.id}
              review={review}
              siteId={site.id}
              canManage={canManage}
              canApproveHighRisk={canApproveHighRisk}
            />
          ))
        ) : (
          <p className="border-line text-muted border p-5 text-sm">
            Bekleyen değişiklik yok. Yayındaki bilgiler onaylanan içerikle
            eşleşiyor.
          </p>
        )}
      </section>

      <section aria-labelledby="freshness-heading" className="space-y-4">
        <h2 id="freshness-heading" className="display-sm font-normal">
          Güncellik takvimi
        </h2>
        {data.sources.length ? (
          <ul className="grid gap-3">
            {data.sources.map((source) => (
              <SourceSchedule
                key={source.id}
                source={source}
                siteId={site.id}
                canManage={canManage}
                state={
                  report.freshness.find((item) => item.sourceId === source.id)
                    ?.state
                }
              />
            ))}
          </ul>
        ) : (
          <p className="border-line text-muted border p-5 text-sm">
            Bu site için henüz bilgi kaynağı yok.
          </p>
        )}
      </section>

      {history.length ? (
        <section aria-labelledby="history-heading" className="space-y-4">
          <h2 id="history-heading" className="display-sm font-normal">
            Karar geçmişi
          </h2>
          {history.map((review) => (
            <ReviewCard
              key={review.id}
              review={review}
              siteId={site.id}
              canManage={canManage}
              canApproveHighRisk={canApproveHighRisk}
            />
          ))}
        </section>
      ) : null}
    </PageContainer>
  );
}

function ConflictItem({ item }: { item: Contradiction }) {
  return (
    <li className="text-sm">
      <p className="font-semibold">
        {item.kind === "price_conflict" ? "Fiyat çelişkisi" : "Tutarsızlık"}
        {item.kind === "contradiction" ? ` · ${item.factKind}` : ""}
      </p>
      <p className="text-muted mt-1">
        {item.sides
          .map((side) => `${side.sourceTitle}: ${side.display}`)
          .join(" / ")}
      </p>
    </li>
  );
}

function ReviewCard({
  review,
  siteId,
  canManage,
  canApproveHighRisk,
}: {
  review: KnowledgeReview;
  siteId: string;
  canManage: boolean;
  canApproveHighRisk: boolean;
}) {
  const title = `${review.sourceName} – ${review.kind === "source_removed" ? "sayfa kaldırıldı" : "içerik değişti"}`;
  const highRisk = review.riskFlags.some((flag) => HIGH.has(flag));
  const acknowledge = review.riskFlags.filter((flag) => HIGH.has(flag));
  const headingId = `review-${review.id}`;
  return (
    <section
      aria-labelledby={headingId}
      className="border-line bg-paper space-y-4 border p-5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={headingId} className="text-lg font-medium">
          {title}
        </h3>
        <span className="border-line rounded-full border bg-white px-2.5 py-1 text-xs font-semibold">
          {label(review.status)}
        </span>
        {review.riskFlags.map((flag) => (
          <span
            key={flag}
            className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${HIGH.has(flag) ? "border-red-300 bg-red-50 text-red-900" : "border-line bg-white"}`}
          >
            {HIGH.has(flag) ? "yüksek" : "düşük"} · {label(flag)}
          </span>
        ))}
      </div>
      <p className="text-muted text-sm">
        {date(review.createdAt)} tarihinde algılandı
        {review.errorCode ? ` · tarama sonucu ${review.errorCode}` : ""}
        {review.decidedAt
          ? ` · ${date(review.decidedAt)} tarihinde karar verildi`
          : ""}
        {review.rolledBackAt
          ? ` · ${date(review.rolledBackAt)} tarihinde geri alındı`
          : ""}
      </p>
      <dl
        aria-label={`${review.sourceName} etkisi`}
        className="grid gap-2 text-sm sm:grid-cols-3"
      >
        {[
          ["Eklenen bölümler", review.impact.chunks_added],
          ["Kaldırılan bölümler", review.impact.chunks_removed],
          ["Kaldırılan sayfalar", review.impact.pages_removed],
          [
            "Değişen fiyat bölümleri",
            (review.impact.price_chunks_added ?? 0) +
              (review.impact.price_chunks_removed ?? 0),
          ],
          [
            "Kaynak gösteren yanıtlar (30 gün)",
            review.impact.recent_answers_citing,
          ],
        ].map(([term, value]) => (
          <div key={term} className="border-line border bg-white p-3">
            <dt className="text-muted">{term}</dt>
            <dd className="font-semibold">{value ?? 0}</dd>
          </div>
        ))}
      </dl>
      {review.preview ? (
        <div
          role="region"
          aria-label={`${review.sourceName} değişiklik önizlemesi`}
          className="grid gap-3 text-sm lg:grid-cols-2"
        >
          <div>
            <h4 className="font-semibold">Yayından çıkacaklar</h4>
            <ul className="mt-2 space-y-1">
              {review.preview.removed.length ? (
                review.preview.removed.map((line) => (
                  <li key={line} className="border-l-4 border-red-400 pl-3">
                    <span className="sr-only">Kaldırıldı: </span>
                    {line}
                  </li>
                ))
              ) : (
                <li className="text-muted">Yok</li>
              )}
            </ul>
          </div>
          <div>
            <h4 className="font-semibold">Yayına girecekler</h4>
            <ul className="mt-2 space-y-1">
              {review.preview.added.length ? (
                review.preview.added.map((line) => (
                  <li key={line} className="border-l-4 border-emerald-500 pl-3">
                    <span className="sr-only">Eklendi: </span>
                    {line}
                  </li>
                ))
              ) : (
                <li className="text-muted">Yok</li>
              )}
            </ul>
          </div>
          {review.preview.truncated ? (
            <p className="text-muted">Yalnızca ilk 20 satır gösteriliyor.</p>
          ) : null}
        </div>
      ) : null}
      {review.decisionNote ? (
        <p className="text-sm">İnceleme notu: {review.decisionNote}</p>
      ) : null}

      {canManage && review.status === "pending" ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {highRisk && !canApproveHighRisk ? (
            <p role="note" className="text-sm">
              Yüksek riskli değişiklik: sahip veya yönetici onaylamalıdır.
            </p>
          ) : (
            <form
              action={approveKnowledgeChange}
              aria-label={`${review.sourceName} değişikliğini onayla`}
              className="border-line space-y-3 rounded-lg border bg-white p-4"
            >
              <input type="hidden" name="siteId" value={siteId} />
              <input type="hidden" name="reviewId" value={review.id} />
              {acknowledge.length ? (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold">
                    Her riski kabul edin
                  </legend>
                  {acknowledge.map((flag) => (
                    <label
                      key={flag}
                      className="flex min-h-11 items-center gap-3 text-sm"
                    >
                      <input
                        type="checkbox"
                        name="risk"
                        value={flag}
                        required
                        className="focus-ring h-5 w-5"
                      />
                      {label(flag)} riskini inceledim
                    </label>
                  ))}
                </fieldset>
              ) : null}
              <label className="block text-sm font-semibold">
                İnceleme notu
                <input
                  name="note"
                  required
                  minLength={3}
                  maxLength={500}
                  className={input}
                />
              </label>
              <button type="submit" className={primary}>
                {review.kind === "source_removed"
                  ? "Kaldırmayı onayla"
                  : "Değişikliği onayla"}
              </button>
            </form>
          )}
          <form
            action={rejectKnowledgeChange}
            aria-label={`${review.sourceName} değişikliğini reddet`}
            className="border-line space-y-3 rounded-lg border bg-white p-4"
          >
            <input type="hidden" name="siteId" value={siteId} />
            <input type="hidden" name="reviewId" value={review.id} />
            <label className="block text-sm font-semibold">
              Gerekçe
              <input
                name="note"
                required
                minLength={3}
                maxLength={500}
                className={input}
              />
            </label>
            <button type="submit" className={button}>
              {review.kind === "source_removed" ? "Sayfayı koru" : "Reddet"}
            </button>
          </form>
        </div>
      ) : null}
      {canManage && review.status === "approved" ? (
        <form
          action={rollbackKnowledgeChange}
          aria-label={`${review.sourceName} değişikliğini geri al`}
          className="flex flex-wrap items-end gap-3"
        >
          <input type="hidden" name="siteId" value={siteId} />
          <input type="hidden" name="reviewId" value={review.id} />
          <label className="block grow text-sm font-semibold">
            Geri alma gerekçesi
            <input
              name="note"
              required
              minLength={3}
              maxLength={500}
              className={input}
            />
          </label>
          <button type="submit" className={button}>
            Geri al
          </button>
        </form>
      ) : null}
    </section>
  );
}

const stateText = {
  stale: "güncel değil – ziyaretçilere yanıt vermiyor",
  expiring: "3 gün içinde süresi dolacak",
  awaiting_review: "değişiklik inceleme bekliyor",
  failed: "tarama başarısız – ziyaretçilere yanıt vermiyor",
} as const;

function SourceSchedule({
  source,
  siteId,
  canManage,
  state,
}: {
  source: ReviewSource;
  siteId: string;
  canManage: boolean;
  state: keyof typeof stateText | undefined;
}) {
  const crawlable = source.sourceType === "site" || source.sourceType === "url";
  return (
    <li className="border-line bg-paper grid gap-3 border p-4 sm:grid-cols-[1fr_auto] sm:items-center">
      <div className="text-sm">
        <p className="text-base font-medium">{source.name}</p>
        <p className="text-muted mt-1">
          {label(source.sourceType)} · {label(source.publicationStatus)} · her{" "}
          {source.freshnessTtlHours} saatte · {date(source.freshUntil)} tarihine
          kadar geçerli
          {crawlable ? ` · sonraki tarama ${date(source.nextRecrawlAt)}` : ""}
        </p>
        {state ? (
          <p className="mt-1 font-semibold">{stateText[state]}</p>
        ) : null}
      </div>
      {canManage ? (
        <div className="flex flex-wrap items-end gap-2">
          <form
            action={setKnowledgeFreshness}
            aria-label={`${source.name} için tarama takvimi`}
            className="flex items-end gap-2"
          >
            <input type="hidden" name="siteId" value={siteId} />
            <input type="hidden" name="sourceId" value={source.id} />
            <label className="text-sm font-semibold">
              Yeniden tarama sıklığı
              <select
                name="hours"
                defaultValue={String(
                  schedules.find(
                    (item) => item.hours === source.freshnessTtlHours,
                  )?.hours ?? 720,
                )}
                className={input}
              >
                {schedules.map((item) => (
                  <option key={item.hours} value={item.hours}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className={button}>
              Kaydet
            </button>
          </form>
          {crawlable && source.publicationStatus === "approved" ? (
            <form action={requestApprovedRecrawl}>
              <input type="hidden" name="siteId" value={siteId} />
              <input type="hidden" name="sourceId" value={source.id} />
              <button
                type="submit"
                className={button}
                aria-label={`${source.name} kaynağını inceleme için yeniden tara`}
              >
                İnceleme için yeniden tara
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
