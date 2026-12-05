# ADR: İdempotent ve PII içermeyen analytics ledger

## Bağlam

P3.2 aynı lead yolunu sayfa görünümünden satış aksiyonuna kadar izlemeli; ham
event ile funnel, soru drop-off, qualified rate ve speed-to-lead raporu aynı
sonucu vermelidir. Tarayıcı kaynaklı payload güvenilmezdir, reklam engelleyici
ve offline durumları kullanıcı akışını bozmamalı, tenant verisi karışmamalıdır.

## Karar

- Kanonik taxonomy `view`, `open`, `message`, `field`, `form`, `result`, `lead`,
  `route`, `booking`, `handoff` olarak sabittir.
- Her event istemci/server tarafından seçilen UUID ile bir kez yazılır. Aynı ID
  ve aynı payload no-op, aynı ID ve farklı payload conflict'tir.
- Tenant ve site browser payload'ından alınmaz; doğrulanmış widget session veya
  server authorization bağlamından gelir. Public tablo RLS + minimum grant ile
  yalnız tenant üyelerine okunur, yazma yalnız service role RPC'sidir.
- Serbest metadata yoktur. Sekiz anahtarlı allowlist yalnız bounded string,
  boolean ve duration taşır; e-posta, telefon, token/secret örüntüsü hem
  TypeScript hem Postgres'te reddedilir. Kullanıcı mesajı event'e veya loga
  kopyalanmaz.
- Widget view/open/message event'lerini doğrulanmış sunucu akışında üretir.
  Analytics yazımı hata verirse konuşma devam eder. Harici/browser producer'ı
  stable ID'li bounded kuyruğu tekrar gönderir; database duplicate'i yutar.
- Rapor ayrı mutable aggregate tablosu kullanmaz. Seçili timezone ve yarı açık
  UTC aralığındaki RLS-filtreli ham satırlar tek deterministik fonksiyonla
  funnel, drop-off, qualified rate, speed-to-lead ve journey'ye çevrilir. CSV
  aynı report nesnesinden üretilir.

## Alternatifler

- İstemcinin organization/site göndermesi reddedildi: cross-tenant spoof'a açık
  olurdu.
- Serbest JSON payload reddedildi: PII/secret ve sınırsız cardinality riski
  taşırdı.
- Ayrı günlük aggregate tablosu reddedildi: ilk sürümde raw/report drift ve
  rebuild operasyonu yaratırdı.
- Telemetri hatasında kullanıcı aksiyonunu fail etmek reddedildi: analytics
  satış akışının side-effect kapısı değildir.

## Sonuçlar ve riskler

10.000 event üstü seçili aralık repository sınırında durur; yüksek hacimde
partition/rollup gerekir, fakat rollup raw-ledger reconciliation olmadan
authoritative sayılamaz. Aylık report on-demand üretilir; planlı e-posta
dağıtımı ayrı otomasyon/notification kapsamıdır. Event retention P3.4'te
tanımlanacaktır.

## Geri alma

UI/API ve server producer normal kod geri alımıyla kapatılır. Uygulanmış
migration değiştirilmez; yeni append-only migration ile RPC execute grant'i ve
authenticated select grant'i geri çekilir. Ham event kanıtı silinmez.
