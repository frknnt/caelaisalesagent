# CRM outcome ve revenue sync runbook'u

Karar:
[`ADR-20261206-crm-outcome-revenue-canonicalization.md`](../decisions/ADR-20261206-crm-outcome-revenue-canonicalization.md).

## Kurulum

1. Connector config tenant/site ile eşleşmelidir. Webhook için server-only
   `CRM_WEBHOOK_SECRETS` JSON nesnesine connector UUID -> en az 32 karakter HMAC
   secret yazılır. Secret browser'a veya loga çıkmaz.
2. Pull scheduler yalnız server-only `CRM_SYNC_WORKER_TOKEN` ile
   `POST /api/internal/crm-sync` çağırır. Batch 1-100 normalize event içerir.
3. Webhook `POST /api/crm/v1/outcomes` exact JSON body, `x-cael-event-id`,
   `x-cael-timestamp` ve `x-cael-signature: v1=<hex>` gönderir. İmza girdisi
   `<timestamp>.<event-id>.<exact-body>` biçimidir.

## Normal işletim

- CRM her retry'da aynı event ID ve aynı `occurredAt` değerini korur. `inserted`
  ilk kabulü, `duplicate` exact retry'ı gösterir. `IDEMPOTENCY_CONFLICT` için
  yeni ID üretmeyin; producer'ın değişen payload'ını düzeltin.
- Stage/outcome/revenue zamanları açık UTC offset'i (`Z` veya `±hh:mm`)
  taşımalıdır; offset'siz yerel zaman reddedilir, kabul edilen değer UTC
  ISO-8601'e normalize edilir. Revenue integer minor unit ve uppercase currency
  taşır.
- `/app/revenue` timezone filtresiyle revenue, win rate, no-show ve sales cycle
  gösterir. Currency totals ayrı kalır. “CRM data missing” uyarısı varken
  metrikler partial'dır; eksik değer sıfır diye raporlanmaz.
- Pull yanıtı `{ inserted, duplicate, rejected }` döner; `rejected` içindeki
  `TENANT_DENIED`, `IDEMPOTENCY_CONFLICT` ve `CRM_EVENT_INVALID` event'leri
  aynen tekrar denenmez, producer mapping'i düzeltilir.
- 48 saattir başarılı sync almayan kaynak raporda “stale” görünür ve sitesi
  eksik veri sayılır. Qualified lead'ler CRM kaydı olsun olmasın aynı raporda
  sayılır (“Qualified with CRM record N of M”).
- Normal manual fallback CRM'i geçmez. Yalnız owner/admin bilinçli override
  kutusunu kullanabilir; conflict ledger kazanan/kaybeden event'i saklar.

## Olay inceleme

- Out-of-order şüphesinde `crm_outcome_events` sırasını
  `occurred_at, ingested_at,id` ile inceleyin; canonical event ID'lerini geçmiş
  event'i silerek düzeltmeyin.
- Duplicate/replay için event ID ve payload hash karşılaştırılır. Body, secret,
  müşteri PII'si veya imza loglanmaz.
- Tenant incident'ında organization/site/connector/qualification zincirini ve
  RLS membership'i kontrol edin. Cross-tenant event DB'de `42501` olmalıdır.
- Currency hatasında tutarı dönüştürmeyin veya varsayılan currency atamayın;
  producer mapping'ini düzeltin.

## Güvenli durdurma ve geri alma

Pull scheduler'ı durdurun, webhook secret'ını rotate edin ve endpointi kapatın.
Gerekirse yeni append-only migration ile `record_crm_outcome` execute grant'ini
geri çekin. Geçmiş outcome, revenue ve conflict ledger'ını silmeyin.
