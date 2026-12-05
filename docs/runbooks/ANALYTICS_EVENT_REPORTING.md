# Analytics event ve rapor runbook'u

Karar:
[`ADR-20261204-idempotent-pii-free-analytics-ledger.md`](../decisions/ADR-20261204-idempotent-pii-free-analytics-ledger.md).

## Normal işletim

1. `/app/analytics` varsayılan olarak aktif ayı `Europe/Istanbul` zaman
   diliminde açar. Month ve IANA timezone birlikte UTC `[from,to)` aralığına
   çevrilir.
2. `Raw events` sayısı seçili aralıktaki RLS-filtreli ledger satırıdır. Funnel,
   qualified rate, speed-to-lead, question drop-off ve journey aynı satır
   listesi üzerinden hesaplanır.
3. `Export CSV` ekrandaki aynı ay/timezone filtresini ve aynı report
   fonksiyonunu kullanır. CSV
   session/event/time/type/surface/campaign/lead/field kimliklerini taşır;
   properties ve kullanıcı içeriğini dışa çıkarmaz.
4. Widget session açılışında view/open, ilk kabul edilen mesajda message event'i
   server-side yazılır. Analytics hatası yalnız yapılandırılmış reason code ile
   loglanır ve sohbeti durdurmaz.

## Duplicate ve offline kontrolü

- Event producer aynı retry için aynı UUID'yi korur. Aynı ID + aynı canonical
  payload `duplicate`, farklı payload `analytics_event_idempotency_conflict`
  olmalıdır.
- Browser offline veya endpoint ad blocker tarafından kesilmişse event bounded
  kuyrukta kalır; sonraki flush aynı ID'leri yollar. Kuyruk kabul yanıtından
  önce temizlenmez. Kullanıcı form/chat aksiyonu telemetri yüzünden reddedilmez.
- Conflict görüldüğünde yeni ID üretip gizlemeyin; producer'ın timestamp veya
  correlation alanını retry sırasında değiştirmesini düzeltin.

## PII ve tenant incident kontrolü

- Properties anahtarları yalnız `step`, `outcome`, `reason_code`, `schema_key`,
  `route`, `source`, `qualified`, `duration_ms` olabilir. E-posta, telefon,
  mesaj, ad, token, secret veya serbest nested JSON kabul edilmez.
- Organization/site doğrulanmış session veya signed-in context'ten gelmelidir.
  Browser'dan gelen tenant alanını kullanmayın.
- Cross-tenant şüphesinde aynı event ID'yi değil organization/site/session/lead
  zincirini ve RLS membership'i karşılaştırın; payload veya loga kullanıcı
  içeriği kopyalamayın.

## Raw/report reconciliation

Seçili aralığın event satırlarını `occurred_at,id` sırasıyla alın. Dashboard
`rawEventCount`, journey event toplamı ve CSV data satırı toplamı eşit
olmalıdır. Funnel her taxonomy adımında distinct session, qualified rate
distinct qualified lead / distinct lead, speed-to-lead lead sonrası ilk
route/booking/handoff süresidir. Eşitsizlikte önce timezone `[from,to)` sınırını
ve duplicate ID'leri kontrol edin.

## Güvenli durdurma

Public ingestion endpoint'ini kapatın ve server producer'ı durdurun. Gerekirse
yeni append-only migration ile `record_analytics_event` execute grant'ini geri
çekin. Geçmiş ham eventleri güncellemeyin veya silmeyin.
