# P5.1 kanit - CRM outcome, won/lost ve revenue sync

Tarih: 2026-12-06. Yerel Supabase stack (CLI 3.4.0), sifir DB reset sonrasi.

## Komutlar ve sonuclar

| Komut                                                                                  | Sonuc                                                                   |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `npx supabase db reset`                                                                | PASS (P5.1 migration + seed CRM snapshot)                               |
| `npx supabase test db supabase/tests/database/crm_revenue_sync_test.sql`               | 35/35 PASS                                                              |
| `npx supabase test db` (tum pgTAP)                                                     | 34 dosya / 1085 assertion PASS                                          |
| `npx vitest run tests/unit/revenue.test.ts tests/component/revenue-dashboard.test.tsx` | 10/10 PASS                                                              |
| `CAEL_NEXT_DIST_DIR=.next-check npm run check`                                         | PASS (55 dosya / 721 Vitest + lint/typecheck/format + production build) |
| `npm run test:e2e -- tests/e2e/harness/revenue.spec.ts`                                | 6/6 PASS (sign-in setup + 5 P5.1)                                       |
| `npm run test:e2e -- --no-build tests/e2e/standard/harness-closed.spec.ts`             | 5/5 PASS (smoke)                                                        |

## Kartin zorunlu testleri

- Out-of-order stage: gec gelen eski `qualified` stage saklanir, canonical stage
  `won` kalir (pgTAP).
- Duplicate outcome: ayni event ID + ayni payload no-op; ayni ID + degisen
  payload `40001`; ayni an farkli offset (`+03`) ayni duplicate (pgTAP, E2E
  webhook 200 inserted / duplicate / 409).
- Currency/timezone: lowercase currency DB ve API'de red; minor unit tam sayi;
  currency toplamlari ayri; offset'siz `occurredAt` red, offset'li deger UTC'ye
  normalize; rapor IANA timezone ay araligi, gecersiz timezone hata sayfasi
  (unit, pgTAP, E2E).
- Manual/CRM conflict: sales'in normal manuel kaydi CRM'i ezmez; sales override
  denemesi `42501`; owner override canonical olur; conflict ledger
  kazanan/kaybeden event'i saklar (pgTAP).

## RLS / grants allow-deny

- Allow: tenant A uyesi CRM opportunity okur; service_role `record_crm_outcome`;
  authenticated `record_manual_crm_outcome`.
- Deny: anon tablo okuma `42501`; authenticated dogrudan insert `42501`;
  `private.record_crm_candidate` authenticated/anon icin execute yok ve cagri
  `42501`; tenant B tenant A opportunity/event okuyamaz; cross-tenant
  organization/site event `crm_tenant_denied`; webhook cross-tenant 403.

## Bitis kriteri

- Qualified lead ve revenue ayni akista: rapor `lead_qualifications` (band
  `qualified`) ile CRM opportunity'lerini ayni kumede birlestirir; "Qualified
  with CRM record N of M" metrigi CRM kaydi olmayan qualified lead'i gorunur
  tutar.
- Veri gelmeyen musteri: hic basarili sync'i olmayan site "CRM data missing", 48
  saatten uzun sessiz kaynak "stale" uyarisi; eksik metrik "No data", sifir
  degil.

## Ekran

`screenshots/revenue-375.png`, `screenshots/revenue-1440.png` (axe temiz, yatay
tasma yok, klavye ile filtre).

## Denenemeyen

Gercek CRM hesabi (HubSpot/Pipedrive vb.) ve provider-ozel pull adaptoru; hosted
Supabase; Safari/Firefox; fiziksel ekran okuyucu. UI referans dosyasi
(`docs/CAEL_AI_SALES_AGENT_UI_REFERANS.md`) repository'de yok.
