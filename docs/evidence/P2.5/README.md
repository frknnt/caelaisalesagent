# P2.5 evidence - Instant Result template system

Date: 2026-12-02

## Delivered

- Tenant/site scoped `result_templates`, immutable versions, session-linked
  `instant_results`, hashed expiring shares and consent-evidenced delivery
  records; explicit grants, RLS and service-only generation.
- Human-reviewed draft/publish RPC contract. P2.4 mapping now accepts the
  bounded kebab-case keys used by the three built-in templates.
- Deterministic section engine, missing-data assumptions, source labels,
  vertical disclaimers, PII input allowlist/minimization, risky
  health/legal/finance claim block and provider-failure narrative fallback.
- Working `agency-readiness`, `manufacturer-fit` and `education-path` demos.
  Each persisted result points to its conversion session and exact template
  version.
- Downloadable CSP-bounded HTML, seven-day opaque private share, and explicit
  transactional-consent email draft. The DB stores the recipient hash rather
  than the email address; public share HTML contains no session ID.
- Shared renderer integration for standalone and P2.4-mapped widget forms,
  including result loading/failure behavior without rolling back a completed
  form submission.

## Test evidence

- `CAEL_NEXT_DIST_DIR=.next-check npm run check`: PASS; format, ESLint,
  typecheck, 40 files / 600 unit+component tests and production build. The first
  sandboxed run had only the known loopback probe `EACCES`; the unchanged
  permitted full rerun passed. A genuine widget gzip overage found in that first
  run was fixed without relaxing the 6 KiB limit.
- Clean zero DB after `npm run db:reset`: all 23 pgTAP files / 617 assertions
  PASS, including P2.5 30/30 and P2.4 mapping. `db:types:check` PASS;
  security/performance advisors `No issues found`.
- Current production builds, real Chrome: P2.4 context mapping + P2.5 + smoke
  13/13 PASS. Focused final P2.5 share, email-consent and failure pass 5/5.
- Three template outputs were visually inspected. Playwright verified 375 and
  1440 px reflow, no horizontal overflow, keyboard path and axe WCAG tags.
  Screenshots: `screenshots/agency-readiness-375.png`,
  `screenshots/manufacturer-fit-1440.png`, `screenshots/education-path-375.png`.

## Safety and isolation proof

- Unit: missing required input is never inferred; unknown/PII keys and
  email/phone values are removed; risky professional claims are blocked; timeout
  and unsafe narrative both use deterministic fallback; same input keeps exact
  section structure/hash.
- pgTAP: anon/auth/service grants, editor/viewer allow-deny, cross-tenant deny,
  explicit publish, session/template composite links, immutable idempotency,
  email consent completeness and recipient hash storage.
- Browser: each of the three outputs is backed by an `instant_results` row with
  non-null session; download succeeds; private share hides actions and session
  ID; email denial and explicit consent success are both proven.

## Not exercised / known limits

- No hosted Supabase, production deploy, paid/real LLM, external email provider,
  Safari/Firefox, physical phone or physical screen reader was used. Email
  delivery intentionally opens a user-controlled local mail client; a future
  server-side provider requires a separate connector, retry/dead-letter and
  approved server secret.
- The AI narrative port was proven with deterministic fake/failure behavior;
  real model quality is not claimed. Deterministic sections remain the
  authoritative result.
- `docs/CAEL_AI_SALES_AGENT_UI_REFERANS.md` is absent; the existing product
  language plus responsive, keyboard, axe and visual evidence was used.
- Full E2E, upgrade-path migration and failure-proof E2E remain Pilot gate
  (`P2.7`) work under the compact test profile.
