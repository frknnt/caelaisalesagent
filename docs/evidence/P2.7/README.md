# P2.7 evidence - Appointment, webhook and generic CRM connector

Date: 2026-12-03

## Delivered

- Tenant-scoped connector config, Vault secret reference, durable outbox,
  deterministic mapping, bounded retry/dead-letter, append-only run ledger and
  owner/admin manual retry.
- Generic CRM upsert, HMAC signed webhook and authoritative calendar
  slot/booking adapters. Lead, dossier and source snapshots travel together;
  authoritative external IDs are linked idempotently.
- Inbox single-screen delivery panel with status, attempts, error code, external
  IDs, appointment and manual retry. Standard build excludes the fake connector
  route.

## Passing evidence

- `npm run test`: 43 files / 613 tests PASS. Format, ESLint, TypeScript and
  production build PASS.
- Fresh isolated DB (`caelaisalesagent-p27-zero`): 34 migrations + seed; 25
  pgTAP files / 685 assertions PASS. P2.7 connector profile 43/43 PASS;
  canonical DB types exact; security/performance advisors `No issues found`.
- Existing local DB append-only upgrade history is synchronized through
  `20261203093000`; no migration was edited.
- Real Chrome focused P2.7 + sign-in: 2/2 PASS. CRM duplicate upsert, mapping
  dead-letter + UI retry, signed webhook, expired calendar token, authoritative
  slot/booking, duplicate claim/appointment, axe and 375/1440 overflow checks.
- `npm run test:failure-proof -- --e2e`: PASS; intentional unit/browser failure
  returned non-zero and left JUnit, screenshot and trace evidence.
- Screenshots visually inspected: `screenshots/connectors-375.png`,
  `screenshots/connectors-1440.png`.

## Blocking pilot-gate evidence

The required full E2E suite is not green, so P2.7 is not marked DONE. On both
the existing stack and the fresh P2.7 stack, the P2.7 connector test passes but
the full suite ends at 190 passed, 11 failed, 3 skipped. Failures are outside
the P2.7 connector scope: existing P0.5 widget storage/rate-limit/CSP/revoke and
mobile p95 checks, P2.1 editor overflow, P2.2 standalone fixture, and P1.4
widget conversation fixture/isolation/keyboard checks. Expectations were not
weakened and those prior-task files were not changed.

## Not exercised / rollback

No hosted Supabase, production deploy, paid CRM/calendar/webhook, Safari,
Firefox, physical device or physical screen reader was used. Test connectors are
local and no external paid call was made. Application code can be reverted;
applied local migrations remain append-only and require a new migration to
revoke grants/disable configs while preserving audit rows.
