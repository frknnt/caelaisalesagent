# ADR: CRM outcome ve revenue canonicalization

## Bağlam

P5.1 aynı qualified lead'i CRM stage, won/lost/no-show ve revenue ile
ilişkilendirmelidir. Webhook tekrarları, pull sonuçları, geç gelen stage'ler ve
manual fallback aynı opportunity için çelişkili değerler üretebilir. Geçmişi
yeniden yazmak, eksik sync'i sıfır saymak veya para birimlerini toplamak kabul
edilmez.

## Karar

- Her CRM/manual aday immutable `crm_outcome_events` ledger'ına yazılır. Event
  UUID + canonical payload hash exact duplicate'i no-op, farklı payload'ı
  conflict yapar.
- Canonical stage, outcome ve revenue birbirinden bağımsız seçilir. Öncelik:
  owner/admin'in explicit manual override'ı `30`, CRM webhook/pull `20`, normal
  manual fallback `10`; eşit öncelikte daha yeni `occurred_at`, tam eşitlikte
  UUID lexical sırası kazanır. Out-of-order event ledger'da kalır, geçmişi geri
  sarmaz.
- Farklı değerler `crm_conflicts` içinde kazanan/kaybeden event ve
  `source_precedence`, `newer_event` veya `manual_override` nedeni ile audit
  edilir. Sales normal manual kayıt yapabilir; override yalnız owner/admin'dir.
- Tenant/site/connector/qualification zinciri DB'de doğrulanır. Browser tabloya
  yazamaz; webhook ve pull yalnız service-role RPC kullanır. Webhook exact body
  üzerinde HMAC-SHA256, beş dakikalık timestamp ve event-ID eşleşmesi ister;
  kalıcı replay/idempotency kararı DB ledger'ındadır.
- Para integer minor unit + ISO 4217 üç harfli uppercase currency ile saklanır.
  Rapor para birimlerini ayırır. Zamanlar `timestamptz`/UTC saklanır, rapor
  tenantın seçtiği IANA timezone'dan `[from,to)` UTC aralığı üretir.
- `crm_sync_states` hiç veri gelmemiş, stale ve error kaynaklarını ayrı tutar;
  rapor eksik müşteriyi sıfır revenue gibi göstermez.
- Opportunity attribution snapshot'ı qualification/lead/session/schema/variant
  alanlarını taşır. P5.2 variant kimliğini bu alana yazabilir; P5.1 deney atama
  mantığı kurmaz.

## Alternatifler

- Son gelen her şeyi kazanmış saymak reddedildi: geç webhook stage'i sonucu geri
  sarabilir.
- CRM'i koşulsuz kazanmış saymak reddedildi: doğrulanmış operasyonel düzeltme
  yapılamazdı. Explicit ve rol kapılı manual override bu yüzden ayrıdır.
- Currency'siz decimal revenue reddedildi: yuvarlama ve çapraz para birimi
  toplamı üretirdi.
- Mutable tek outcome satırı reddedildi: duplicate, conflict ve audit kanıtını
  yok ederdi.

## Sonuçlar ve riskler

Provider'a özel stage mapping connector'ın normalize edilmiş sözleşmesine
aittir; bu task generic canonical alanları taşır. `CRM_WEBHOOK_SECRETS` server
ortamında connector UUID anahtarlı secret map'idir; büyük tenant sayısında Vault
tabanlı runtime lookup'a taşınmalıdır. Hosted veya gerçek CRM kanıtı olmadan
yalnız local contract adapter kanıtlanır.

## Geri alma

Endpoint ve UI normal kod geri alımıyla kapatılır. Uygulanmış migration
değiştirilmez; yeni append-only migration ile RPC execute grant'leri geri
çekilir ve sync worker durdurulur. Outcome/revenue/conflict ledger'ı silinmez.
