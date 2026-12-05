# P3.2 kanıtı

## Kapsam

Sabit event taxonomy; session/lead/surface/campaign correlation; tenant-safe,
idempotent ve PII allowlist'li ingestion; ham ledger'dan funnel, question
drop-off, qualified rate ve speed-to-lead; aylık IANA timezone raporu, CSV ve
aynı-session journey dashboard'u.

## Sonuçlar

- Dar Vitest: analytics contract/dashboard/offline queue ve widget producer
  testleri PASS; widget gzip performans bütçesi korunuyor.
- Sıfır DB reset ve güncel seed PASS.
- Tam pgTAP: 27 dosya, 747/747 PASS; P3.2 21/21.
- DB types exact; security ve performance advisor `No issues found`.
- Gerçek Chrome: P3.2 5/5 PASS; mevcut smoke 3/3 PASS. 375/1440, axe, yatay
  taşma, klavye, boş aralık, güvenli error, IANA timezone ve CSV download
  kanıtlandı.
- Final `CAEL_NEXT_DIST_DIR=.next-check npm run check`: format, ESLint,
  typecheck, 47 dosya / 628 Vitest ve production build PASS. İlk kısıtlı turda
  yalnız loopback probe `EACCES` aldı; normal yerel izinli değişikliksiz tam tur
  network-guard dahil 628/628 geçti.

## Raw / aggregate tutarlılığı

Unit contract aynı ID'yi dedupe eder ve raw event sayısını journey toplamı,
funnel distinct session, qualified rate, question drop-off, speed-to-lead ve CSV
satırlarıyla aynı input üzerinden doğrular. Dashboard repository'si ayrı
aggregate kaynağı okumaz; report ve CSV aynı `buildAnalyticsReport` sonucudur.
Yerel seed journey'sinde 6 raw event tek session altında view -> open -> field
-> form -> lead -> route sırasıyla görünür.

## İzolasyon ve güvenlik

P3.2 pgTAP; anon deny, authenticated read-only, service-only write RPC, tenant A
allow / tenant B deny, organization-site mismatch deny, taxonomy deny, 31 günlük
offline pencere, exact duplicate no-op, changed-payload conflict ve PII/serbest
key deny kontrollerini kapsar. Widget producer kullanıcı mesajını event veya
loga taşımaz; analytics arızası konuşma akışını durdurmaz.

## Görsel kanıt

- `screenshots/analytics-375.png`
- `screenshots/analytics-1440.png`

## Denenemeyenler

Hosted Supabase, production deploy, gerçek reklam engelleyici uzantısı,
Safari/Firefox, fiziksel cihaz ve fiziksel ekran okuyucu denenmedi. Ad blocker
ve offline davranışı ağ hatası atan bounded queue testiyle, gerçek Chrome'da
güvenli error/empty durumlarıyla kanıtlandı. Ücretli API kullanılmadı.
