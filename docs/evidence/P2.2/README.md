# P2.2 evidence - four conversion renderers

Date: 2026-11-30--2026-12-01

## Delivered

- One published conversion schema renders through chat card, inline iframe,
  modal dialog and standalone public URL.
- All surfaces use the same answer payload, client/server validation and
  completion contract. Completion events persist the explicit surface.
- Public uploads use a private bucket and server verification; sessions pin the
  published schema version and complete atomically once.
- Theme tokens are bounded, host CSS is isolated by iframe, and foreground
  colors are corrected to accessible contrast.
- Modal focus trap, Escape/close focus restoration, error-summary focus,
  responsive layouts and reduced-motion styles are covered.

## Test evidence

- `npm run test`: 37 files / 573 tests PASS. The first sandboxed run had one
  loopback `EACCES`; the permitted local rerun passed 573/573.
- P2.2 focused unit/component/widget: 3 files / 15 tests PASS.
- P2.2 Chromium E2E: 6/6 PASS. This covers all four surfaces, server validation,
  375x900, 1440x900 and 667x375 layouts, axe, host-theme isolation, modal
  keyboard behavior and distinct analytics surfaces.
- Existing harness smoke: 4/4 PASS.
- Production builds: standard and harness builds PASS during the final E2E run.
- Isolated zero database: 20 pgTAP files / 535 assertions PASS; P2.2 is 23/23.
  Security and performance advisors report no issues; generated database types
  match.
- P2.2-scoped Prettier, ESLint and `npm run typecheck`: PASS.

The root `npm run check` wrapper is not green because an ignored, separate
`klox-brand/` working directory is nevertheless scanned by root Prettier and
ESLint. Its five formatting findings and two CommonJS lint findings predate and
are outside P2.2; none of those files was changed.

## Screenshots

- `screenshots/standalone-375.png`
- `screenshots/standalone-1440.png`

Both screenshots were visually inspected. The form has no horizontal overflow
and the public surface does not include the marketing header/footer.

## Not tested / risks

- Hosted Supabase, production deployment, Safari, Firefox, physical devices and
  a physical screen reader were not tested.
- Public session creation still needs an edge/distributed rate limit before
  production exposure.
- `docs/CAEL_AI_SALES_AGENT_UI_REFERANS.md` is absent; the existing product
  visual language and the UI/UX accessibility guidance were used.
- P2.1 remains `NOT STARTED` in the live roadmap although its uncommitted
  implementation is present. P2.2 must not be marked `DONE` until that
  dependency record and the root quality wrapper are reconciled.

## Rollback

No hosted migration or deployment was performed. Application files can be
reverted normally. Applied database migrations must never be edited; disable new
RPC grants and objects with a new append-only migration.

## Official closure (2026-12-01)

The two blockers above are resolved: P2.1 is `DONE` in the live roadmap (commit
`72e13d5`) and the root quality wrapper now excludes `klox-brand/`. The P2.2
card's required tests were re-run without changes to the tests:

- `CAEL_NEXT_DIST_DIR=.next-check npm run check`: PASS (format, lint, typecheck,
  37 files / 575 Vitest, production build).
- P2.2 unit + component (`conversion-renderer`, `conversion-renderers`): 2 files
  / 7 tests PASS.
- Fresh isolated zero database (temporary 655xx stack, removed afterwards): 23
  migrations + seed, 20 pgTAP files / 535 assertions PASS, P2.2 23/23.
- Real Chromium with both production builds: P2.2 renderers 5/5 plus sign-in and
  smoke, 9/9 PASS. Same payload/validation across surfaces, 375/1440/667
  layouts, axe, host-theme isolation, modal keyboard behavior and per-surface
  completion events are covered.

Full E2E is deferred to the Pilot gate (P2.7). The "Not tested / risks" items
above still apply.
