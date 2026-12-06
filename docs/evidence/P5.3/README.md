# P5.3 kanit - Insan onayli iyilestirme ve prompt-to-form

Tarih: 2026-12-06. Yerel Supabase stack (CLI 3.4.0), sifir DB reset sonrasi.
Gercek ucretli LLM cagrisi yapilmadi: unit testler `FakeLlm`, E2E ucretsiz
deterministik `demo` adaptorunu (fiyat 0) kullanir.

## Komutlar ve sonuclar

| Komut                                                                         | Sonuc                                                                           |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `npx supabase db reset`                                                       | PASS (P5.3 migration sifir DB'de)                                               |
| `npx supabase test db supabase/tests/database/improvement_proposals_test.sql` | 52/52 PASS                                                                      |
| `npm run db:types:check` / `npm run db:advisors`                              | Tipler eslesiyor / advisor bulgusu yok                                          |
| `npx vitest run tests/unit/improvements.test.ts`                              | 23/23 PASS                                                                      |
| `CAEL_NEXT_DIST_DIR=.next-check npm run check`                                | PASS (57 dosya / 764 Vitest + format/lint/typecheck + build)                    |
| `npm run test:e2e -- tests/e2e/harness/improvements.spec.ts`                  | 4/4 PASS (sign-in + 3 P5.3; ilk turda axe `landmark-unique` bulgusu duzeltildi) |
| `npm run test:e2e -- --no-build tests/e2e/standard/harness-closed.spec.ts`    | 5/5 PASS (smoke)                                                                |

## Kartin zorunlu testleri

- Uretilen invalid schema: desteklenmeyen alan tipi, eksik step alani, http
  redirect, JSON olmayan cikis, gecersiz rubric/result template `invalid` doner
  ve proposal yazilmaz (unit). DB `create_improvement_proposal` gecersiz
  definition ve rubric'i reddeder (pgTAP).
- Riskli alan/consent: consent ekleme/degistirme/kaldirma ve hassas soru (TC
  kimlik) high; dosya yukleme ve redirect medium; zorunlu pazarlama izni,
  iletisim kaldirma, yeni zorunlu soru ek bayrak (unit). DB riskleri kendisi
  yeniden hesaplar, istemcinin dusurme denemesi reddedilir; high risk'i editor
  yayinlayamaz; onaylanmamis risk `improvement_risk_unacknowledged` (pgTAP).
  E2E: prompt'tan uretilen taslakta `sensitive_field` ve `consent_changed`
  gorunur, onaylanmadan tarayici formu gondermez.
- Auto publish yok: LLM refusal/unavailable/rate limit/timeout/invalid output,
  emergency stop, butce asimi ve butce okunamamasi yan etkisiz (unit);
  service_role publish execute yetkisiz, dogrudan insert reddedilir (pgTAP);
  E2E'de taslak olustuktan sonra form tablosunda satir yok, yayin yalniz risk
  onayi + not ile.
- Oneri kaniti: analytics onerisi kanitsiz veya sample 0 ile DB'de reddedilir
  (pgTAP); 30 ziyaretci altinda taslak yok, kanit metric/oran/pay/payda/
  sample/pencere tasir (unit); E2E'de 40 seeded `field` olayi -> kanitli oneri
  -> onayli yayin (v2) -> rollback (v1).

## RLS / grants allow-deny

- Allow: tenant A uyeleri proposal/event okur; editor taslak olusturur, low risk
  yayinlar, reddeder ve rollback yapar; owner/admin high risk yayinlar.
- Deny: anon okuma; authenticated dogrudan insert/update; viewer taslak ve
  karar; editor high risk; service_role publish; tenant B okuma ve karar; icerik
  degistirme `improvement_proposal_immutable`; event update
  `improvement_events_append_only`; reddedilmis taslagin yayini ve ikinci
  rollback `improvement_transition_invalid`; stale taban
  `improvement_proposal_stale`.

## Bitis kriteri

AI yalniz taslak uretir (proposal satiri, form degismez); yayin imzali insan
onayi, risk onayi ve not ister; her yayin `conversion_schema_versions`'ta yeni
versiyon ve proposal'da diff + `content_hash` + append-only karar ledger'i
tasir; rollback onceki yayin versiyonuna doner.

## Ekran

`screenshots/improvements-375.png`, `screenshots/improvements-1440.png` (axe
temiz, yatay tasma yok).

## Denenemeyen

Gercek LLM saglayicisi ve ucretli API kalitesi (kullanici onayi olmadan
yapilmadi), gercek trafik, hosted Supabase, Safari/Firefox, fiziksel ekran
okuyucu, tum pgTAP ve tum E2E turu (gorev ilgili testlerle sinirli). UI referans
dosyasi repository'de yok.
