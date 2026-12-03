# Connector delivery ve manual retry runbook'u

Karar:
[`ADR-20261203-durable-connector-outbox-ve-vault.md`](../decisions/ADR-20261203-durable-connector-outbox-ve-vault.md).

## Kurulum ve secret rotasyonu

- Connector yalniz owner/admin tarafindan `configure_connector` RPC'siyle
  olusturulur. Kind `generic_crm`, `webhook` veya `calendar`; endpoint
  production icin HTTPS; mapping `fields` ve `required` listesi tasir.
- Plaintext secret yalniz RPC input'udur; public tabloda veya browser
  payload'inda gorunmemelidir. Bos secret ile config guncelleme mevcut Vault
  secret'ini korur; yeni secret verilmesi Vault kaydini rotate eder.
- Token expiry gecmisse worker dis servise gitmez. Token yenilenip config
  version'i arttirildiktan sonra dead-letter job panelden retry edilir.

## Normal isletim

1. Scheduler server-only `POST /api/internal/connectors` endpoint'ini
   `CONNECTOR_WORKER_TOKEN` ile cagirir.
2. Panelde pending/processing/retry-wait/completed/dead-letter, attempt/max, son
   reason code ve authoritative external ID gorulur.
3. CRM mapping veya remote schema degisirse once config mapping duzeltilir,
   sonra `Retry delivery` kullanilir. Viewer retry yapamaz.
4. Calendar slotlari remote servisten okunur; kullanici sectikten sonra DB
   booking job'i tekil idempotency key ile olusturur. Appointment external ID
   gelmeden booked sayilmaz.

## Olay ve dead-letter islemi

- `MAPPING_FAILED`: required path ve dossier snapshot'ini kontrol edin; LLM
  ozeti evidence/mapping kaynagi yapmayin.
- `EXPIRED_TOKEN` / `AUTH_REJECTED`: secret/token rotate edin; loga secret
  yazmayin.
- `TIMEOUT`, `RATE_LIMITED`, `UNAVAILABLE`: otomatik backoff'u bekleyin. Max
  attempt sonrasi remote servis sagligina bakip manual retry yapin.
- `INVALID_ENDPOINT` / `INVALID_RESPONSE`: config/remote contract duzelmeden
  retry etmeyin.
- Webhook replay suphelerinde `x-cael-event-id`, bounded timestamp ve alici
  replay store'unu inceleyin; body veya signature'i PII loguna kopyalamayin.

## Guvenli durdurma

Config'i disable edin ve worker scheduler'ini durdurun. Gerekirse yeni
append-only migration ile claim/config/retry RPC execute grant'lerini geri
cekin. Job/run/external link kayitlarini silmeyin; olay kaniti olarak koruyun.
