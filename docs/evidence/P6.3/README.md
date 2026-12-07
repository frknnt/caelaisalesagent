# P6.3 kanit - Advanced flow canvas ve template marketplace

Tarih: 2026-12-07. Yerel Supabase stack, CLI 3.4.0. Mevcut yarim implementasyon
korunup tamamlandi; hosted/production, ucretli API veya gercek dis connector
cagrisi yapilmadi. UI referans dosyasi repository'de yoktu; mevcut tasarim
sistemi kullanildi.

## Komutlar ve sonuclar

| Komut                                                                                              | Sonuc                                                                |
| -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `npx vitest run tests/unit/flow-canvas.test.ts`                                                    | 13/13 PASS                                                           |
| `npx supabase test db supabase/tests/database/flow_canvas_marketplace_test.sql`                    | 75/75 PASS                                                           |
| `CAEL_NEXT_DIST_DIR=.next-check npm run check`                                                     | PASS: format, lint, typecheck, 61 dosya / 820 test, production build |
| `npx supabase db reset && npx supabase test db`                                                    | PASS: sifir DB, 49 migration, 39 dosya / 1391 assertion              |
| `npm run db:types:check`                                                                           | Tipler local public schema ile eslesiyor                             |
| `npm run db:advisors`                                                                              | Security ve performance: sorun yok                                   |
| `npm run test:e2e -- --no-build ...flow-canvas.spec.ts ...smoke.spec.ts ...harness-closed.spec.ts` | 13/13 PASS                                                           |

## Zorunlu test ve bitis kaniti

- Cycle/dead-end: condition self/later-field cycle, detached binding ve
  satisfiable olmayan condition hem TS hem DB tarafinda deterministik
  reddedilir.
- Tenant/RBAC allow-deny: uye yalniz kendi overlay/clone/event kayitlarini okur;
  anon, viewer mutasyonu, editor public yayin, service-role guarded RPC,
  tenant-B source/clone/update, dogrudan tablo yazma ve private helper cagrisi
  reddedilir.
- Broken connector: missing/disabled/expired/cross-site connector save veya
  publish'i reddeder; publish oncesi tekrar kontrol vardir.
- Rollback: onceki conversion schema version'i ve onun canvas overlay'i aynen
  geri gelir; yeni version history'de kalir.
- Template guvenligi: bindings ve tenant ID'leri snapshot'tan cikar; secret,
  script ve unsafe regex tum yayinlari, PII/tenant URL public yayini engeller;
  finding secret degerini tutmaz. Public version bagimsiz reviewer + tekrar scan
  olmadan listelenmez veya clone edilemez.
- Clone/update: clone hedef tenant'ta unpublished draft'tir; onayli yeni version
  bildirim uretir ve apply yalniz yeni draft yazar.
- UI: 375 ve 1440 px ekran goruntusu, yatay tasma kontrolu, keyboard Alt+arrow,
  accessible isimler, axe, loading/empty/error route'lari ve safe notice'lar
  dogrulandi. Kanitlar `screenshots/` altindadir.

## Denenemeyenler ve risk

- Hosted Supabase, Safari/Firefox, fiziksel ekran okuyucu ve gercek marketplace
  reviewer operasyonu denenmedi.
- Canvas tool node'u bilerek side-effect calistirmaz; yalniz mevcut connector
  kaydina referans verir. Gercek teslim mevcut permission/onay/idempotent outbox
  katmaninda kalir.
- Scan kural tabanlidir; yeni secret/malware kaliplari yeni append-only kural
  gerektirir. Geri alma: form version rollback; marketplace icin reject/yeni
  version; acil durumda yeni migration ile RPC grant'lerini geri cekme.
