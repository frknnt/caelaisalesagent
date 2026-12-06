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
  title: "Knowledge review",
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
    text: "Change approved. The reviewed version now answers visitors.",
  },
  rejected: {
    tone: "ok",
    text: "Change rejected. Visitors keep the approved version.",
  },
  rolled_back: {
    tone: "ok",
    text: "Rolled back to the previously approved version.",
  },
  schedule_saved: { tone: "ok", text: "Freshness schedule saved." },
  recrawl_queued: {
    tone: "ok",
    text: "Recrawl queued. New content waits here for review.",
  },
  recrawl_failed: {
    tone: "error",
    text: "Recrawl was not queued (a job may already be running).",
  },
  knowledge_risk_unacknowledged: {
    tone: "error",
    text: "Acknowledge every risk before approving.",
  },
  knowledge_high_risk_requires_admin: {
    tone: "error",
    text: "Price, removal and personal-data changes need an owner or admin.",
  },
  knowledge_note_required: {
    tone: "error",
    text: "Write a short note (3–500 characters).",
  },
  knowledge_source_disabled: {
    tone: "error",
    text: "The source is disabled. Reject this change or re-approve the source first.",
  },
  knowledge_review_stale: {
    tone: "error",
    text: "The approved version changed since this review; reload it.",
  },
  knowledge_candidate_stale: {
    tone: "error",
    text: "The fetched content is older than its freshness period. Recrawl first.",
  },
  knowledge_rollback_unavailable: {
    tone: "error",
    text: "This change can no longer be rolled back.",
  },
  knowledge_freshness_invalid: {
    tone: "error",
    text: "Choose a period between 1 hour and 365 days.",
  },
  knowledge_permission_denied: {
    tone: "error",
    text: "You do not have permission for this change.",
  },
  invalid_input: { tone: "error", text: "The request was not valid." },
  action_failed: {
    tone: "error",
    text: "The action failed. Nothing changed for visitors.",
  },
};

const schedules = [
  { hours: 24, label: "Daily" },
  { hours: 168, label: "Weekly" },
  { hours: 720, label: "Monthly" },
];

const date = (value: string | null) =>
  value ? new Date(value).toISOString().slice(0, 16).replace("T", " ") : "—";

const label = (code: string) => code.replaceAll("_", " ");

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
        <h1 className="display-md">Knowledge review</h1>
        <p className="text-body mt-4">Create a site to review its knowledge.</p>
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
          <p className="text-label text-muted">Knowledge quality</p>
          <h1 className="display-md mt-2 font-normal">Knowledge review</h1>
          <p className="text-body mt-3 max-w-2xl">
            Recrawled content never reaches visitors on its own. Each change
            waits here with its impact until a person approves it, and every
            approval can be rolled back.
          </p>
          {sites.data.length > 1 ? (
            <nav aria-label="Sites" className="mt-4 flex flex-wrap gap-2">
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
          Knowledge sources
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
          Knowledge gaps
        </h2>
        <dl className="grid gap-3 sm:grid-cols-4">
          {[
            ["Unanswered questions (30 days)", report.unansweredTotal],
            ["Price conflicts", report.priceConflicts.length],
            ["Contradictions", report.contradictions.length],
            ["Sources answering visitors", report.servedSources],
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
              Unanswered topics
            </h3>
            {report.unansweredTopics.length ? (
              <ul className="mt-3 space-y-3">
                {report.unansweredTopics.map((topic) => (
                  <li key={topic.label} className="text-sm">
                    <p className="font-semibold">
                      {topic.label} · {topic.count} question
                      {topic.count === 1 ? "" : "s"}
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
                No unanswered questions in the last 30 days.
              </p>
            )}
          </section>
          <section
            aria-labelledby="conflicts-heading"
            className="border-line border p-5"
          >
            <h3 id="conflicts-heading" className="text-lg font-medium">
              Conflicts between live sources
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
                No conflicting prices, percentages or durations.
              </p>
            )}
            {report.priceConflicts.length ? (
              <p role="note" className="mt-3 text-sm">
                While prices conflict the agent names no price and offers a
                person instead. Fix or disable one of the sources.
              </p>
            ) : null}
          </section>
        </div>
      </section>

      <section aria-labelledby="pending-heading" className="space-y-4">
        <h2 id="pending-heading" className="display-sm font-normal">
          Changes awaiting review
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
            No changes are waiting. Production knowledge matches what was
            approved.
          </p>
        )}
      </section>

      <section aria-labelledby="freshness-heading" className="space-y-4">
        <h2 id="freshness-heading" className="display-sm font-normal">
          Freshness schedule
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
            No knowledge sources for this site yet.
          </p>
        )}
      </section>

      {history.length ? (
        <section aria-labelledby="history-heading" className="space-y-4">
          <h2 id="history-heading" className="display-sm font-normal">
            Decision history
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
        {item.kind === "price_conflict" ? "Price conflict" : "Contradiction"}
        {item.kind === "contradiction" ? ` · ${item.factKind}` : ""}
      </p>
      <p className="text-muted mt-1">
        {item.sides
          .map((side) => `${side.sourceTitle}: ${side.display}`)
          .join(" vs ")}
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
  const title = `${review.sourceName} – ${review.kind === "source_removed" ? "page removed" : "content changed"}`;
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
            {HIGH.has(flag) ? "high" : "low"} · {label(flag)}
          </span>
        ))}
      </div>
      <p className="text-muted text-sm">
        Detected {date(review.createdAt)}
        {review.errorCode ? ` · crawl result ${review.errorCode}` : ""}
        {review.decidedAt ? ` · decided ${date(review.decidedAt)}` : ""}
        {review.rolledBackAt
          ? ` · rolled back ${date(review.rolledBackAt)}`
          : ""}
      </p>
      <dl
        aria-label={`${review.sourceName} impact`}
        className="grid gap-2 text-sm sm:grid-cols-3"
      >
        {[
          ["Passages added", review.impact.chunks_added],
          ["Passages removed", review.impact.chunks_removed],
          ["Pages removed", review.impact.pages_removed],
          [
            "Price passages changed",
            (review.impact.price_chunks_added ?? 0) +
              (review.impact.price_chunks_removed ?? 0),
          ],
          ["Answers citing it (30 days)", review.impact.recent_answers_citing],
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
          aria-label={`${review.sourceName} change preview`}
          className="grid gap-3 text-sm lg:grid-cols-2"
        >
          <div>
            <h4 className="font-semibold">Leaves production</h4>
            <ul className="mt-2 space-y-1">
              {review.preview.removed.length ? (
                review.preview.removed.map((line) => (
                  <li key={line} className="border-l-4 border-red-400 pl-3">
                    <span className="sr-only">Removed: </span>
                    {line}
                  </li>
                ))
              ) : (
                <li className="text-muted">Nothing</li>
              )}
            </ul>
          </div>
          <div>
            <h4 className="font-semibold">Enters production</h4>
            <ul className="mt-2 space-y-1">
              {review.preview.added.length ? (
                review.preview.added.map((line) => (
                  <li key={line} className="border-l-4 border-emerald-500 pl-3">
                    <span className="sr-only">Added: </span>
                    {line}
                  </li>
                ))
              ) : (
                <li className="text-muted">Nothing</li>
              )}
            </ul>
          </div>
          {review.preview.truncated ? (
            <p className="text-muted">Only the first 20 lines are shown.</p>
          ) : null}
        </div>
      ) : null}
      {review.decisionNote ? (
        <p className="text-sm">Review note: {review.decisionNote}</p>
      ) : null}

      {canManage && review.status === "pending" ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {highRisk && !canApproveHighRisk ? (
            <p role="note" className="text-sm">
              High-risk change: an owner or admin must approve it.
            </p>
          ) : (
            <form
              action={approveKnowledgeChange}
              aria-label={`Approve ${review.sourceName}`}
              className="border-line space-y-3 rounded-lg border bg-white p-4"
            >
              <input type="hidden" name="siteId" value={siteId} />
              <input type="hidden" name="reviewId" value={review.id} />
              {acknowledge.length ? (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold">
                    Acknowledge each risk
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
                      I reviewed {label(flag)}
                    </label>
                  ))}
                </fieldset>
              ) : null}
              <label className="block text-sm font-semibold">
                Review note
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
                  ? "Approve removal"
                  : "Approve change"}
              </button>
            </form>
          )}
          <form
            action={rejectKnowledgeChange}
            aria-label={`Reject ${review.sourceName}`}
            className="border-line space-y-3 rounded-lg border bg-white p-4"
          >
            <input type="hidden" name="siteId" value={siteId} />
            <input type="hidden" name="reviewId" value={review.id} />
            <label className="block text-sm font-semibold">
              Reason
              <input
                name="note"
                required
                minLength={3}
                maxLength={500}
                className={input}
              />
            </label>
            <button type="submit" className={button}>
              {review.kind === "source_removed" ? "Keep the page" : "Reject"}
            </button>
          </form>
        </div>
      ) : null}
      {canManage && review.status === "approved" ? (
        <form
          action={rollbackKnowledgeChange}
          aria-label={`Roll back ${review.sourceName}`}
          className="flex flex-wrap items-end gap-3"
        >
          <input type="hidden" name="siteId" value={siteId} />
          <input type="hidden" name="reviewId" value={review.id} />
          <label className="block grow text-sm font-semibold">
            Rollback reason
            <input
              name="note"
              required
              minLength={3}
              maxLength={500}
              className={input}
            />
          </label>
          <button type="submit" className={button}>
            Roll back
          </button>
        </form>
      ) : null}
    </section>
  );
}

const stateText = {
  stale: "stale – not answering visitors",
  expiring: "expires within 3 days",
  awaiting_review: "change awaiting review",
  failed: "crawl failed – not answering visitors",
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
          {source.sourceType} · {source.publicationStatus} · every{" "}
          {source.freshnessTtlHours} h · valid until {date(source.freshUntil)}
          {crawlable ? ` · next recrawl ${date(source.nextRecrawlAt)}` : ""}
        </p>
        {state ? (
          <p className="mt-1 font-semibold">{stateText[state]}</p>
        ) : null}
      </div>
      {canManage ? (
        <div className="flex flex-wrap items-end gap-2">
          <form
            action={setKnowledgeFreshness}
            aria-label={`Schedule ${source.name}`}
            className="flex items-end gap-2"
          >
            <input type="hidden" name="siteId" value={siteId} />
            <input type="hidden" name="sourceId" value={source.id} />
            <label className="text-sm font-semibold">
              Recrawl every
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
              Save
            </button>
          </form>
          {crawlable && source.publicationStatus === "approved" ? (
            <form action={requestApprovedRecrawl}>
              <input type="hidden" name="siteId" value={siteId} />
              <input type="hidden" name="sourceId" value={source.id} />
              <button
                type="submit"
                className={button}
                aria-label={`Recrawl ${source.name} for review`}
              >
                Recrawl for review
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
