# P2.4 evidence - page context, UTM and proactive triggers

Date: 2026-12-02

## Delivered

- The widget captures a minimized page path, masked/bounded title, referrer
  hostname, `utm_source` / `utm_medium` / `utm_campaign`, campaign and bounded
  custom context. Query/fragment, UTM term/content and PII-like values are
  dropped before routing; custom context is never persisted.
- `page`, `dwell`, `scroll`, `return_visit` and `exit_intent` triggers support
  priority, IANA-time-zone quiet hours, per-rule frequency windows and a global
  prompt gap. Dismissal mutes all prompts for 24 hours.
- Without consent, frequency state is tab-only and return-visit is disabled.
  Explicit consent enables identifier-free counter persistence; rejection or
  revocation removes it.
- SPA `pushState`, `replaceState` and `popstate` changes re-read context. A
  selected rule can only resolve to that site's server-owned schema/result key;
  a published schema opens through the existing chat conversion renderer.
- The custom integration contract is the `cael:context` browser event; no global
  Cael object or widget token is exposed on the host page.

## Test evidence

- `CAEL_NEXT_DIST_DIR=.next-check npm run check`: PASS in the permitted local
  environment (format, ESLint, typecheck, 39 files / 591 Vitest, production
  build). The first sandboxed run was 590/591 only because the sandbox denied
  the network-guard test's loopback probe with `EACCES`; the unchanged full
  rerun passed.
- Focused P2.4/widget unit run: 3 files / 76 tests PASS. Generated loader/frame
  assets match source and both remain below the existing 6 KiB gzip budgets.
- Fresh isolated zero database (`caelaisalesagent-p24-zero`): 25 migrations +
  current seed; 22 pgTAP files / 587 assertions PASS. P2.4 is 25/25, including
  RLS/grants, cross-tenant form/trigger denial, service-only context recording,
  PII/minimization and revoked-session denial. Generated types match; security
  and performance advisors report no issues.
- Real Chrome with fresh standard+harness production builds: P2.4 5/5 plus
  sign-in/smoke 4/4, total 9/9 PASS. It covers UTM spoof/minimization, consent
  rejection, trigger spam, SPA route changes, custom campaign/context,
  CTA-to-form mapping, scroll/exit intent, context API failure fallback,
  keyboard, axe and 375/1440 layouts.
- Screenshots were visually inspected: `screenshots/proactive-375.png` and
  `screenshots/proactive-1440.png`; no overlap with host content controls or
  horizontal overflow was observed.

## Not tested / risks

- Hosted Supabase, production deployment, Safari, Firefox, physical devices and
  a physical screen reader were not tested. No paid API was called.
- P2.5's result-template renderer does not exist yet; P2.4 stores and returns
  the bounded `result_template_key` contract without rendering it.
- Host-provided UTM/campaign/custom values are routing hints, never identity or
  authorization. A spoof can only choose another eligible mapping of the same
  site.
- A CMP that decides after initial load must dispatch `cael:context` after the
  launcher is mounted. Known initial consent may use
  `data-context-consent="true"`.
- Public widget/session endpoints retain the existing production risk: add an
  edge/distributed rate limit before public production exposure.
- `docs/CAEL_AI_SALES_AGENT_UI_REFERANS.md` is absent; the existing isolated
  widget language plus responsive, keyboard and axe evidence was used.

## Rollback

No hosted migration or deployment was performed. Application changes can be
reverted normally. Once the migration is applied to a shared database, do not
edit it; revoke the RPC/grants and disable new objects with a new append-only
migration.
