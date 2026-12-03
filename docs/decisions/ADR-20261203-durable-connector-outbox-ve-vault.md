# ADR-20261203: Durable connector outbox, Vault ve deterministik teslimat

## Baglam

P2.7 qualification route niyetini CRM, webhook ve takvime guvenilir bicimde
tasimalidir. Dis servis gecici hata verebilir; ayni route veya booking istegi
tekrar gelebilir. Secret'in browser, public tablo veya loga cikmasi ve LLM'in
mapping/retry karari vermesi kabul edilemez.

## Karar

1. Route kaydi ayni transaction icinde `connector_jobs` outbox satirlarini
   olusturur. Connector, operation ve idempotency key unique'tir; worker
   `FOR UPDATE SKIP LOCKED` ile claim eder.
2. Mapping yalniz surumlu JSON field path'lerinden deterministik uygulanir.
   Eksik required alan `MAPPING_FAILED` dead-letter olur; LLM mapping, retry,
   external ID veya slot uretmez.
3. Generic CRM `contacts/upsert`, webhook signed POST, calendar ise
   authoritative slot listesi ve booking endpoint'i kullanir. Ayni CRM contact
   ID birden fazla qualification dossier'ina baglanabilir; her qualification ve
   connector icin tek link vardir.
4. Webhook HMAC-SHA256 imzasi timestamp, event ID ve exact body uzerindedir.
   Alici timestamp penceresini ve event replay'ini reddetmelidir.
5. Secret Supabase Vault'ta tutulur; public config yalniz secret UUID tasir.
   Decrypted secret yalniz service-role runtime RPC'sinden okunur. Token expiry
   network yan etkisinden once fail-closed kontrol edilir.
6. Retry siniflari deterministiktir: timeout/408/429/5xx retry; auth, mapping,
   invalid response/endpoint ve expired token dead-letter. Exponential backoff
   DB'de hesaplanir; manual retry owner/admin ile sinirlidir.
7. `connector_runs` append-only'dir. Authenticated ve service worker dogrudan
   insert/update/delete yapamaz; completion/failure security-definer RPC'leri
   audit satirini yazar.
8. Loopback endpoint yalniz test harness + loopback APP_BASE_URL ikilisinde
   kabul edilir. Production worker HTTPS disi/private endpoint'i reddeder.

## Sonuclar ve geri alma

Job, external link/appointment ve run log tenant RLS + minimum grants
altindadir. Worker token server-only kalir; standart build test connector
route'unu 404 verir. Hosted migration uygulanmadi. Geri almada eski migration
degistirilmez; yeni append-only migration ile worker/config/retry RPC grant'leri
kapatilir ve connector config'leri disabled yapilir. Gecmis run kayitlari
silinmez.
