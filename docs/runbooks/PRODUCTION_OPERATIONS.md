# P4.4 Production operasyonları: ortam, SLO, status ve alert

Bu runbook hazırlık sözleşmesidir. Repository'de gerçek production hesabı,
deploy, restore veya secret kanıtı yoktur. Bunlar açık kullanıcı talimatından
sonra ayrı bir change kaydıyla yürütülür.

## Ortam ayrımı

Production ve staging ayrı uygulama deploy'u, ayrı Supabase project ref'i, ayrı
publishable/secret key, ayrı widget token anahtarı ve ayrı alert hedefi
kullanır. `readOperationsConfig` aşağıdaki değişkenleri fail-closed doğrular:

- `CAEL_DEPLOYMENT_ENV=staging|production`
- `CAEL_SUPABASE_PROJECT_REF`: o deploy'un ref'i
- `CAEL_STAGING_PROJECT_REF` ve `CAEL_PRODUCTION_PROJECT_REF`: farklı olmalı
- `APP_BASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `CAEL_STATUS_PAGE_URL`: HTTPS
- `CAEL_ALERT_WEBHOOK_URL`: server-only secret reference; değeri loglanmaz

Production verisi staging'e varsayılan olarak kopyalanmaz. Restore tatbikatı
yalnız izole hedefte, kişisel verisi anonimleştirilmiş veya erişimi kapalı halde
yapılır. `SUPABASE_SECRET_KEY`, database password ve alert webhook browser'a
çıkmaz; hiçbirine `NEXT_PUBLIC_` öneki verilmez.

## SLO ve error budget

| Gösterge                  |       Hedef | Pencere          | Alert                          |
| ------------------------- | ----------: | ---------------- | ------------------------------ |
| Uygulama/API başarı oranı |    >= %99,9 | kayan 30 gün     | 5 dk hızlı + 1 saat yavaş burn |
| Widget p95 yanıt          | <= 2.000 ms | 15 dk ve 24 saat | iki pencere de ihlalde page    |
| Alert acknowledgement     |    <= 15 dk | olay başına      | on-call escalation             |
| Kritik olay containment   |    <= 30 dk | olay başına      | incident commander             |

Başarı, beklenen 2xx/3xx ve sözleşmeli 4xx yanıtlarıdır; 5xx, timeout ve yanlış
429 başarı sayılmaz. Veri yokluğu yeşil sayılmaz. `evaluateSlo` bu davranışı
deterministik uygular.

## Status ve alert

- `/api/health` yalnız proses konfigürasyonunu gösterir; dependency ve secret
  ayrıntısı sızdırmaz. Dış uptime probe bu uç ve kritik widget bootstrap için
  ayrı çalışır.
- Public status bileşenleri: Web app, Widget/API, Database/Auth, Workers,
  Connectors. Mesajlarda tenant, PII, request body veya secret yoktur.
- Alert alanları: event, environment, severity, request/trace id, route,
  observed value, threshold, runbook URL. Mesaj/transcript taşınmaz.
- P1 on-call -> 5 dakika sonra incident commander -> 15 dakika sonra ürün sahibi
  ve güvenlik/hukuk. Müşteri bildirimi yalnız yetkili insan tarafından.

## Alert sonrası ilk eylem

1. Alert'i acknowledge et, incident ID aç ve status'u `investigating` yap.
2. Etkiyi tenant/site ve zaman aralığıyla sınırla; içerik/PII loglama.
3. Güvenlik, yanlış agent çıktısı veya harcama riski varsa önce
   `LLM_EMERGENCY_STOP=on`, sonra siteyi `shadow`/`off` yap.
4. `SUPPORT_INCIDENT_RESPONSE.md` akışını izle.
