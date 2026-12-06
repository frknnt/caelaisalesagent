# P5.4 kanit - Knowledge conflict ve onayli yeniden egitim

Tarih: 2026-12-06. Yerel Supabase stack (CLI 3.4.0), sifir DB reset sonrasi.
Gercek ucretli LLM/embedding cagrisi yapilmadi: celiski tespiti ve bosluk raporu
deterministik TypeScript'tir; E2E ingestion'i servis rolu ile isci yerine gecen
yardimci (`store`) taklit eder, embedding uretilmez.

## Komutlar ve sonuclar

| Komut                                                                                                                                                        | Sonuc                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| `npx supabase migration up` (mevcut DB)                                                                                                                      | PASS (upgrade yolu)                                   |
| `npx supabase db reset`                                                                                                                                      | PASS (P5.4 migration sifir DB'de)                     |
| `npx supabase test db .../knowledge_change_review_test.sql .../knowledge_retrieval_test.sql .../knowledge_ingestion_test.sql .../knowledge_storage_test.sql` | 4 dosya / 133 PASS (P5.4 61 + knowledge regresyon 72) |
| `npx supabase test db .../privacy_data_rights_test.sql`                                                                                                      | PASS                                                  |
| `npm run db:types:check` / `npm run db:advisors`                                                                                                             | Tipler eslesiyor / advisor bulgusu yok                |
| `npx vitest run tests/unit/knowledge-conflicts.test.ts tests/unit/knowledge-retrieval.test.ts tests/unit/knowledge-ingestion.test.ts`                        | 3 dosya / 26 PASS                                     |
| `CAEL_NEXT_DIST_DIR=.next-check npm run check`                                                                                                               | Bkz. ilerleme notu                                    |
| `npm run test:e2e -- --project=harness tests/e2e/harness/knowledge-review.spec.ts`                                                                           | 3/3 PASS (sign-in + 375/1440)                         |
| `npm run test:e2e -- --no-build tests/e2e/harness/knowledge.spec.ts tests/e2e/standard/harness-closed.spec.ts`                                               | 9/9 PASS (knowledge regresyon + smoke)                |

## Kartin zorunlu testleri

- Yanlis conflict: "Baslangic paketi 1.500 TL" ile "Kurumsal paket 4.000 TL",
  ayni degerin farkli yazimi (1.500 TL / 1500 TL) ve farkli para birimi celiski
  sayilmaz; ayni kaynak icindeki farklar yok sayilir (unit). E2E'de canli iki
  kaynakta yalniz gercek fiyat celiskisi listelenir, 4.000 TL listelenmez.
- Silinmis sayfa: crawler 404/410'u `CRAWL_PAGE_GONE` (yeniden denenmez) yapar,
  silinmis link sayfasini yeni versiyondan cikarir (unit). Onayli kaynakta
  baslangic sayfasi giderse `source_removed` review acilir, kaynak `failed` olur
  ve retrieval disinda kalir; red onayli versiyonu geri getirir, onay kaynagi
  disable eder (pgTAP + E2E).
- Fiyat celiskisi: recrawl'da degisen fiyat candidate olur, production onayli
  versiyonda kalir ve retrieval eski fiyati dondurur; `price_changed` high risk:
  editor onaylayamaz, risk onayi + not zorunlu (pgTAP + E2E). Canli kaynaklar
  arasi fiyat celiskisinde agent fiyat soylemez, insana devreder (unit:
  `hasConflictingEvidence` -> handoff, cevapta fiyat yok).
- Disabled source: review acilmaz, scheduler is uretmez, onay
  `knowledge_source_disabled`; bosluk raporu disabled kaynagin metnini celiskiye
  katmaz (pgTAP + unit).

## RLS / grants allow-deny

- Allow: tenant A uyeleri review ve event okur; editor low-risk degisikligi
  onaylar/reddeder/rollback yapar ve tazelik suresini degistirir; owner/admin
  high-risk degisikligi onaylar.
- Deny: anon okuma ve RPC; authenticated dogrudan insert/update/delete;
  service_role onay/rollback execute ve dogrudan yazma; private helper'lar;
  viewer kararlari; editor high risk; tenant B okuma, karar ve retrieval; review
  icerik degisikligi `knowledge_review_immutable`; gecersiz gecis
  `knowledge_review_transition_invalid`; event update
  `knowledge_review_events_append_only`; eski taban `knowledge_review_stale`.

## Bitis kriteri

Sistem bilgi boslugunu raporlar: `/app/knowledge/review` son 30 gunun cevapsiz
sorularini (handoff + kaynaksiz cevap) PII maskelenmis konu kumelerine ayirir,
canli kaynaklar arasi fiyat celiskilerini ve diger celiskileri, tazelik durumunu
(stale/expiring/awaiting_review/failed) gosterir. Onaysiz icerik production
knowledge'a girmez: onayli kaynagin `current_version_id`'i her zaman insan
onayli versiyondur; yeni icerik yalniz `approve_knowledge_change` ile
(authenticated insan, risk onayi, not) girer ve her onay rollback edilebilir.

## Ekran

- `screenshots/review-pending-{375,1440}.png`: bekleyen fiyat degisikligi, etki
  sayilari, cikan/giren satir onizlemesi, risk onayi formu, fiyat celiskisi ve
  tazelik takvimi (axe temiz, yatay tasma yok).
- `screenshots/review-decided-{375,1440}.png`: rollback ve onaylanan sayfa
  kaldirma sonrasi karar gecmisi, celiski listesi bos.

## Denenemeyen

Gercek web sitesi crawl'u ve gercek embedding saglayicisi (ucretli API onayi
yok), gercek widget trafigiyle cevapsiz soru verisi (unit ile kanitlandi; E2E
bos durumu gosterir), hosted Supabase, Safari/Firefox, fiziksel ekran okuyucu,
tum pgTAP ve tum E2E turu. UI referans dosyasi
(`docs/CAEL_AI_SALES_AGENT_UI_REFERANS.md`) repository'de yok.
