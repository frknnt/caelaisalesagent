# P2.6 evidence - Qualification, Lead Dossier ve Action Router

Date: 2026-12-02

## Delivered

- Versioned rubric aggregate + immutable published criteria/weights/thresholds;
  deterministic score, reason codes, typed evidence and canonical input hash.
- Dossier fields: need, budget, timeline, authority, objections, source and
  complete consent receipts. Missing values remain explicit and are never
  inferred from model prose.
- AI narrative is stored and rendered separately as context-only, never added to
  evidence or scoring inputs.
- Permission- and consent-gated `human`, `booking`, `quote_request`, `nurture`
  and `self_service` routes. Selection is recorded idempotently; one key cannot
  be reused for a different route. P2.7 side-effects are not executed.
- Single-screen inbox dossier with score, exact rubric version, next action,
  reason/evidence drill-down, explicit missing/consent states and route status.

## Test evidence

- Focused Vitest: 3 files / 9 tests PASS after canonical conversion-consent
  coverage; same input/same score, missing criteria, narrative/evidence split,
  consent gates and loading/error UI states.
- `qualification_router_test.sql`: 25/25 PASS on the existing local DB and a
  fresh isolated zero DB. Viewer/tenant/anon deny, sales allow, cross-tenant
  isolation, rubric/qualification idempotency, nurture consent deny and route
  key conflict are covered.
- Fresh `caelaisalesagent-p26-zero` stack: 29 append-only migrations + seed; all
  24 pgTAP files / 642 assertions PASS. Security and performance advisors report
  `No issues found`; semantic database type check PASS.
- Two current production builds completed. Real Chrome: P2.6 2/2, sign-in setup
  1/1 and smoke 3/3; total 6/6 PASS. Keyboard, axe WCAG tags, 375/1440 reflow,
  no horizontal overflow, explicit empty/error and route feedback are covered.
- Screenshots were visually inspected: `screenshots/lead-dossier-375.png` and
  `screenshots/lead-dossier-1440.png`.

## Not exercised / known limits

- Hosted Supabase, production deploy, paid/real LLM, external CRM/calendar,
  Safari/Firefox, physical phone and physical screen reader were not used.
- Route rows are action intents, not P2.7 booking/webhook/CRM execution. A
  future consumer must keep its own authorization, idempotency and
  retry/dead-letter contract.
- The repository has no `docs/CAEL_AI_SALES_AGENT_UI_REFERANS.md`; existing
  inbox language plus responsive, keyboard, axe and visual evidence was used.
- Full E2E, upgrade-path migration and failure-proof E2E remain Pilot gate P2.7
  work under the compact test profile.

## Rollback

No hosted migration or deploy occurred. Application/UI can be reverted normally.
Applied migrations are not edited; use a new append-only migration to revoke RPC
grants and stop new records while preserving prior evidence.
