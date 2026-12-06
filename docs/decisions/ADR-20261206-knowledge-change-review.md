# ADR-20261206: Knowledge change review and approved re-training

Status: Accepted (P5.4)

## Context

Before P5.4 a recrawl or reindex of an approved knowledge source activated the
new content as soon as ingestion finished. A changed price, a deleted page or
injected text on a crawled site could reach the widget with no human seeing it.
P5.4 requires that unapproved content never enters production knowledge, that
the system reports knowledge gaps (unanswered questions, contradictions, price
conflicts, freshness), and that re-training is approved and can be rolled back.

## Decision

- `knowledge_sources.approved_version_id` pins the version a human approved.
  Retrieval (`retrieve_approved_knowledge`) is unchanged: it still serves
  `current_version_id` of approved, ready, fresh sources. The invariant is that
  `current_version_id` of an approved source is always a human-approved version.
- `complete_ingestion_job` on an approved source compares content digests. The
  same content only renews freshness. Different content becomes a candidate
  version with a `knowledge_change_reviews` row (impact counts and risk flags
  computed in the database); production keeps the approved version and its
  existing `fresh_until`, so stale content leaves retrieval instead of being
  replaced by unreviewed text.
- A deleted page (`CRAWL_PAGE_GONE` / `CRAWL_NO_CONTENT`) on an approved source
  opens a `source_removed` review and the source is failed, so it is out of
  retrieval until a person decides (fail-closed). Linked pages that are gone are
  skipped by the crawler; the start page failing is the removal signal.
- Decisions go only through authenticated RPCs (`approve_knowledge_change`,
  `reject_knowledge_change`, `rollback_knowledge_change`); service_role has no
  execute grant, so no worker or model can approve. Price changes, removals and
  PII are high risk: owner/admin only, each risk acknowledged, a 3-500 character
  note. Reviews are immutable except for a fixed status path and every decision
  is in an append-only event ledger. Disabled sources open no review, the
  scheduler skips them and approval raises `knowledge_source_disabled`.
- Freshness schedule is per source (`set_knowledge_source_freshness`, 1 hour to
  365 days); shortening it shortens `fresh_until` immediately.
- Contradiction and price-conflict detection is deterministic TypeScript
  (`lib/knowledge/conflicts.ts`) over facts with subjects. Clearly different
  subjects are not a conflict; an unclear subject is treated as a conflict, so
  doubt about a price leads to handoff, never a guessed price. The same detector
  drives the runtime `hasConflictingEvidence` handoff and the gap report.

## Consequences

- No new ingestion pipeline: the existing scheduler, reindex dedupe, queue and
  retrieval are reused.
- A recrawled change is invisible to visitors until reviewed; if nobody reviews
  it the source eventually goes stale and stops answering (safe, but it needs
  attention, which the freshness list shows).
- Rollback: the migration is append-only; reverting means a new migration that
  restores the previous `complete_ingestion_job` / `fail_ingestion_job` bodies.
  Existing approved sources were backfilled with
  `approved_version_id = current_version_id`.
