# P2.1 evidence - conversion schema and form editor

Date: 2026-12-01

## Delivered and audited

- One versioned contract covers text, textarea, email, phone, number, select,
  multi-select, date, file and consent fields, steps, options, validations,
  conditions and success actions.
- The template-first editor supports reorder, required fields, condition
  operators, validation limits, file MIME/size rules, consent text/version,
  draft preview, immutable publish and rollback without a visual canvas.
- Server validation rejects unknown, hidden and malformed submission values and
  now returns safe validation errors for malformed nested schema values instead
  of throwing. The database RPC independently rejects malformed definitions.
- Published sessions pin their opening schema version; later publish/rollback
  operations do not change an open session.
- Root quality tooling excludes the separate ignored `klox-brand/` design
  workspace; no file under that workspace was changed.

## Test evidence

- `CAEL_NEXT_DIST_DIR=.next-check npm run check`: PASS. Prettier, ESLint,
  TypeScript, 37 Vitest files / 575 tests and the production build passed. A
  sandboxed preliminary run produced loopback `EACCES`; the exact
  `network-guard` test passed 6/6 outside that sandbox without changing its
  expectation.
- Focused P2.1 unit/component tests: 2 files / 9 tests PASS. Covered conditional
  visibility, hidden-field injection, file + consent receipts, manipulated
  payloads and nested schema values, legacy migration, editor reorder/preview,
  loading/error states, validations and condition operators.
- Isolated zero database: 23 migrations + current seed PASS; 20 pgTAP files /
  535 assertions PASS, including P2.1 27/27. Security and performance advisors
  found no issues; generated public database types match.
- Clean-stack real Chrome: P2.1 plus current smoke 6/6 PASS (including sign-in
  setup). Owner draft/publish/rollback, Editor allow, Viewer deny, keyboard
  order, loading/empty/error, 375x900 and 1440x900 overflow and axe checks all
  passed. Harness and standard production builds both passed.

## Screenshots

- `screenshots/conversion-editor-375.png`
- `screenshots/conversion-editor-1440.png`

Both were visually inspected. Controls remain readable without horizontal
overflow, focusable actions keep at least 44 px height, and the safe action
error is visible at both viewports.

## Not tested and risks

- Hosted Supabase, production deployment, Safari, Firefox, physical devices and
  a physical screen reader were not tested. No paid API was called.
- `docs/CAEL_AI_SALES_AGENT_UI_REFERANS.md` is absent. AGENTS.md does not make
  it a completion artifact for P2.1, so the existing product language plus
  responsive, keyboard and axe evidence was used; the absence remains visible as
  a design-consistency risk.
- JavaScript regular-expression syntax cannot be reproduced exactly by the
  PostgreSQL guard. Schema writes through the application receive full server
  validation before the database RPC; the database still enforces the core
  contract and allowed field types defensively.

## Rollback

No hosted migration or deployment was performed. The audit UI/runtime changes
can be reverted normally. Existing append-only P2.1 migrations were not edited;
if they have been applied elsewhere, disable grants or objects with a new
append-only migration rather than changing history.
