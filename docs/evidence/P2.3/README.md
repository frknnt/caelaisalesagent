# P2.3 evidence - shared state and progressive prefill

Date: 2026-12-01

## Delivered

- `conversion_session_fields`: one state per session field with value, source
  (`conversation_rule`, `conversation_model`, `visitor_form`), confidence and
  status (`suggested`, `provided`, `confirmed`, `rejected`). Service-only RPCs;
  members read their own tenant, anon and other tenants nothing.
- Extraction from visitor messages only: deterministic rules always; model
  extraction through the P1.3 port (`propose_field_values`) validated against
  the schema and the visitor's own words, proven with the fake provider.
- Chat <-> form sync: the form iframe reports its session to the widget frame;
  the frame (which alone holds the widget token) calls
  `POST /api/conversions/v1/prefill`, refreshes on every card opening and every
  finished reply, and shows form progress on the card. The agent prompt lists
  known/missing field labels so it does not ask again.
- Form: confident values prefilled and marked "From your chat"; low confidence
  only offered ("Use this / Dismiss"); edits autosave; a review step requires
  per-field confirmation of email, phone, date and budget before Submit.
- `complete_conversion_session` refuses any critical answer without a matching
  confirmed state (`23514 conversion_field_unconfirmed`) on every surface.

## Required tests

| Card test                           | Evidence                                                                                                                                                                                                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wrong extraction                    | Unit: values failing field validation, ambiguous options, impossible dates, numbers outside the budget clause and model values without visitor evidence are discarded. E2E/pgTAP: invalid value cannot be saved or confirmed; consent is never prefilled.                                               |
| Low confidence                      | Unit: hedged budget 0.45, two emails 0.4 -> offered, not filled. E2E: budget input empty, suggestion shown, "Use this" fills it (`chat-low-confidence-*.png`).                                                                                                                                          |
| Visitor changes the answer          | Unit: newer chat value replaces even a confirmed one as a new suggestion; form edits after a message and dismissed values are kept. pgTAP: changed value loses confirmation and old confirmation cannot complete. E2E: new email in chat replaces the prefilled one, the visitor's own phone edit wins. |
| Chat -> form and form -> chat       | E2E: chat message prefills the card form (4/6 known on the card), card closed, chat continued, reopened with updated value, submitted; stored session is linked to the conversation with `conversation_rule`/`visitor_form` sources and confirmed critical values.                                      |
| Critical value without confirmation | pgTAP + E2E API: submission with an unconfirmed email returns 422 and the session stays open with no answers; confirming a different value returns 409.                                                                                                                                                 |

## Commands

- `CAEL_NEXT_DIST_DIR=.next-check npm run check`: PASS (format, lint, typecheck,
  38 files / 586 Vitest, production build). The first run found two Prettier
  issues in P2.3 files; fixed and re-run.
- Unit while developing: `tests/unit/conversion-state.test.ts` 11/11 (it caught
  a real wrong-extraction bug: budget picked up phone/date digits; fixed by
  reading only the budget clause and strict calendar dates).
- Temporary zero DB (`caelaisalesagent-p23-zero`, 655xx, removed afterwards): 24
  migrations + seed, 21 pgTAP files / 562 assertions PASS (P2.3 27/27, P2.2
  23/23); `db:types:check` exact; advisors `No issues found`.
- Real Chromium, both production builds, fresh DB:
  `npm run test:e2e -- tests/e2e/harness/conversion-renderers.spec.ts tests/e2e/harness/conversion-shared-state.spec.ts tests/e2e/harness/smoke.spec.ts --project=harness`
  13/13 PASS (sign-in, P2.2 5, P2.3 4, smoke 3). Axe clean on review, error and
  confirmed states at 375 and 1440 px; no horizontal overflow.

## Changes to earlier tests

The new rule applies to every surface, so P2.2 tests now confirm the critical
email before submitting: pgTAP setup confirms it, the component test clicks
"Confirm Email", and the E2E server-validation path shows "Invalid email." on
confirmation instead of submission. No expectation was relaxed; the P2.2 E2E
additionally asserts Submit is disabled until confirmation.

## Screenshots (visually inspected)

`screenshots/chat-prefill-1440.png`, `chat-low-confidence-{375,1440}.png`,
`chat-review-1440.png`, `review-{375,1440}.png`, `review-error-375.png`,
`review-confirmed-{375,1440}.png`.

## Not tested / risks

- No real LLM provider exists; model extraction is wired only through tests
  (fake provider). Production uses rule extraction until an adapter is added.
- Hosted Supabase, production deploy, Safari/Firefox, physical devices and a
  physical screen reader were not tested; no paid API was used.
- The form session id is a bearer key for the field API; a distributed rate
  limit is needed before production (same as P2.2).
- `validateSubmission` (P2.1) accepts impossible dates such as 2027-02-31; the
  extractor filters them, the form path needs a separate fix.
- `docs/CAEL_AI_SALES_AGENT_UI_REFERANS.md` is absent; the P2.2 renderer visual
  language was kept.

## Rollback

No hosted change. Revert the application files; disable the new RPCs and restore
the P2.2 body of `complete_conversion_session` with a new append-only migration.
