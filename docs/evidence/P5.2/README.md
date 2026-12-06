# P5.2 kanit - Experiment engine ve soru duzeyi CRO

Tarih: 2026-12-06. Yerel Supabase stack (CLI 3.4.0), sifir DB reset sonrasi.

## Komutlar ve sonuclar

| Komut                                                                      | Sonuc                                                                                            |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `npx supabase db reset`                                                    | PASS (P5.2 migration + seed low-sample deney)                                                    |
| `npx supabase test db supabase/tests/database/experiment_engine_test.sql`  | 60/60 PASS                                                                                       |
| `npx supabase test db` (tum pgTAP)                                         | 35 dosya / 1145 assertion PASS                                                                   |
| `npx vitest run tests/unit/experiments.test.ts`                            | 18/18 PASS                                                                                       |
| `CAEL_NEXT_DIST_DIR=.next-check npm run check`                             | PASS (56 dosya / 740 Vitest + format/lint/typecheck + production build)                          |
| `npm run test:e2e -- tests/e2e/harness/experiments.spec.ts`                | 5/5 PASS (sign-in + 4 P5.2; ilk turda locator strict-mode hatasi duzeltildi, `--no-build` rerun) |
| `npm run test:e2e -- --no-build tests/e2e/standard/harness-closed.spec.ts` | 5/5 PASS (smoke)                                                                                 |

## Kartin zorunlu testleri

- Bir kullanici tek varyant: `(experiment, subject_kind, subject)` unique; ayni
  session tekrar ayni varyant, ayni visitor'in iki session'i tek assignment +
  iki exposure (pgTAP); DB/TS bucket paritesi ortak vektor 3789 (pgTAP + unit);
  E2E'de ayni session iki cagri ayni varyant. Widget body'si `variantKey`
  tasirsa 400 (unit).
- Event leakage: exposure oncesi event, exposure'i olmayan session ve ayni
  session id'li baska tenant event'i atfedilmez; revenue assignment'in
  varyantina duser; sync idempotent (pgTAP).
- Dusuk sample uyarisi: dashboard "Low sample" ve kilitli publish (E2E
  375/1440); `experiment_sample_insufficient` (pgTAP); analiz
  `insufficient_sample` ve varyant basina min 5 conversion (unit).
- Experiment version freeze: baslamis versiyonda varyant agirligi, hedef soru,
  yeni varyant ve silme `experiment_version_frozen`; degisiklik yeni versiyon;
  ayni key icin ikinci canli versiyon `23505` (pgTAP).

## RLS / grants allow-deny

- Allow: tenant A uyeleri deney/ledger okur; editor create/start/pause/
  rollback; owner kazanan yayinlar; service_role assign + sync.
- Deny: anon okuma `42501`; authenticated dogrudan insert `42501`; service_role
  bile ledger'a dogrudan yazamaz; viewer create `experiment_permission_denied`;
  editor kazanan yayinlayamaz; service_role `approve_experiment_winner` execute
  yetkisizdir (insan onayi); tenant B hicbir deney/assignment okumaz ve deneyi
  cozemez; cross-tenant create/assign `experiment_tenant_denied`.

## Bitis kriteri

- Yanlis kesinlik yok: dusuk sample'da karsilastirma yok; yeterli sample'da
  iki-oranli test + aralik + Bonferroni, "Likely better" etiketi ve her zaman
  guven notu ("estimate, not certainty"); revenue yalniz "directional".
- Kazanan insan onayiyla: owner/admin + sample guard + not + belirsizlik onayi;
  karar ledger'i sample snapshot ile; E2E'de UI'dan yayin sonrasi servis
  `published:short`. Pause/rollback herkese control'u servis eder (E2E + pgTAP).

## Ekran

`screenshots/experiments-375.png`, `screenshots/experiments-1440.png` (axe
temiz, yatay tasma yok).

## Denenemeyen

Gercek trafik ve widget renderer entegrasyonu (API + `applyQuestionVariant`
hazir, renderer cagrisi eklenmedi); hosted Supabase; Safari/Firefox; fiziksel
ekran okuyucu. UI referans dosyasi (`docs/CAEL_AI_SALES_AGENT_UI_REFERANS.md`)
repository'de yok.
