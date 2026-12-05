# P4.1 kanit ozeti

- Durum: `BLOCKED`
- Tarih: 2026-12-05
- Neden: Kod, guvenlik ve test teslimleri tamamlandi; ancak bitis kriterindeki
  100+ gercek pilot konusmasi mevcut degil. E2E/seed kayitlari pilot kaniti
  sayilmadi.

## Teslim kaniti

- Site bazinda `off`, `shadow`, `automatic` modlari; automatic yalniz
  owner/admin ve tum gecisler audit'li.
- Shadow taslagi musteriye stream edilmez veya gosterilmez.
- `send`, `edit_send`, `reject`; draft/final/server-side edit diff/kontrollu
  reason/karar veren/zaman damgasi.
- Yan etkili tool cagrilari widget runtime'inda deterministik `dry_run`
  teklifidir; onaydan once executor cagrilmaz.
- Site/tenant RLS, minimum grants, role allow/deny, idempotent staging/decision
  ve pilot oran raporu.

## Test kaniti

- Tam repository kapisi: `CAEL_NEXT_DIST_DIR=.next-check npm run check` PASS;
  format, ESLint, typecheck, 50 dosya / 674 Vitest ve production build yesil.
  Kisitli ilk turdaki loopback `EACCES`, izinli degisikliksiz yeniden kosuda
  gecti.
- Sifir DB reset ve tum pgTAP: 31 dosya / 1001 assertion PASS.
- P4.1 pgTAP: shadow ziyaretci gorunurlugu deny, tenant/RBAC allow-deny,
  automatic permission, audit, edit diff, decision idempotency/conflict ve
  distinct pilot conversation gate ve dry-run kanitlari PASS.
- DB types exact; Supabase security ve performance advisor temiz.
- Son koddan iki production build ile gercek Chromium: P4.1 + sign-in/smoke 6/6
  PASS; 375 ve 1440 px, klavye, axe, empty ve error halleri dahil.
- Ekranlar: `screenshots/shadow-review-empty-375.png`,
  `screenshots/shadow-review-empty-1440.png`.

## Kapanmayan saha kaniti

Bu repository'de en az 100 gercek pilot konusmasina ait karar yoktur. Uygulama
karar oranlarini ayri, `count(distinct conversation_id)` ile bulunan pilot
konusmasi sayisini ayri raporlar ve `sample_ready = false` gosterir. Gercek veri
biriktiginda runbook'taki kontrolle kabul/duzenleme/red oranlari raporlanmali ve
onaysiz side-effect olmadigi audit/outbox kanitiyla dogrulanmalidir.

## Denenmeyenler

Hosted Supabase, production deploy, gercek harici side-effect tool'u,
Safari/Firefox, fiziksel cihaz ve fiziksel ekran okuyucu. Yeni env, secret veya
dependency yoktur. UI referans dosyasi repository'de bulunmadigi icin mevcut
tasarim sistemi, klavye/axe ve iki viewport kaniti kullanildi.
