# Knowledge ingestion runbook

## Güvenlik sınırı

- `INGESTION_WORKER_TOKEN`: en az 32 rastgele byte; browser'a verilmez.
- `INGESTION_MALWARE_SCANNER_URL` ve `INGESTION_MALWARE_SCANNER_TOKEN`:
  server-only scanner hook. Hook JSON `{ "status": "clean" }` veya
  `{ "status": "infected" }` döndürür.
- Queue mesajı yalnız UUID taşır. Log'a source metni, URL query'si, dosya adı,
  PII, fiyat satırı veya scanner cevabı yazılmaz.

## Yerelde otomatik eğitim (F02)

1. Docker ve yerel Supabase çalışırken `.env.local` içinde
   `INGESTION_WORKER_TOKEN` ve `EMBEDDING_PROVIDER_TOKEN` için ayrı ayrı en az
   32 rastgele bayt kullanın. Halihazırdaki uzak servis anahtarını yerel modelle
   paylaşmayın. [Model ayarlarını](KNOWLEDGE_RETRIEVAL.md) aynı dosyaya ekleyin.
2. `docker compose --env-file .env.local -f compose.embeddings.yaml up -d` ile
   yerel embedding sunucusunu başlatın. İlk açılışta model indirilir. Servis
   hazır olduktan sonra `npm run dev` çalıştırın.
3. Yerel Supabase ve geçerli worker token ile geliştirme sunucusu beş saniye
   sonra kuyruğu tarar. Her tur en çok 12 iş alır. 40 saniye dolunca yeni iş
   almayı bırakır, mevcut işi bitirir ve beş saniye sonra tekrar dener.
   `INGESTION_SCHEDULER=off` otomatik taramayı durdurur.
4. Eğitim sayfasında bir metin ekleyin. Satır kendiliğinden yenilenir. “Eğitim
   tamamlandı” ve en az bir parça beklenir. Kaynak taslaktır. İnsan
   incelemesinden sonra yayınlayın. Ayar veya erişim hatası için önce
   yapılandırmayı düzeltip sunucuyu yeniden başlatın, sonra ilgili satırdaki
   “Yeniden dene” düğmesini kullanın. Süre ilk kayıttan itibaren beklemeyi ve
   tekrarları içerir.

## Sunucuda çalıştırma

- Sürekli açık Node sunucusunda `INGESTION_SCHEDULER=on` seçin. Aynı kuyruk için
  tek zamanlayıcı tercih edin. Vercel'de Node döngüsü kapalıdır.
- Dakikalık zamanlamayı destekleyen Vercel planında
  [Cron sınırlarını](https://vercel.com/docs/cron-jobs/usage-and-pricing)
  kontrol edin. İsteğe bağlı `vercel.cron.json` dosyasındaki cron kaydını
  dağıtım yapılandırmasına alın. `GET /api/internal/ingestion` isteği ayrı
  `CRON_SECRET` değerini Bearer olarak bekler. Hem bu değer hem de worker token
  en az 32 karakter olmalıdır. GET toplu çalışır. HEAD iş almaz.
- Harici bir zamanlayıcı için aşağıdaki POST çağrısı tek iş işler.

```text
POST /api/internal/ingestion
Authorization: Bearer <INGESTION_WORKER_TOKEN>
```

`{"processed":false}` o çağrıda iş alınmadığını belirtir. Eski bir kuyruk mesajı
arşivlendiğinde de bu sonuç gelebilir. `true` ise iş `ready`, retry için
`pending` veya kalıcı hata için `failed` olmuştur.

## Retention

Günde en az bir kez:

```text
POST /api/internal/ingestion/retention
Authorization: Bearer <INGESTION_WORKER_TOKEN>
```

Yanıt `claimed` ve Storage'dan gerçekten silinip işaretlenen `deleted`
sayılarını verir. Silme hatası satırı 15 dakika sonra tekrar claim edilebilir.

## Güvenli retry ve poison

1. UI'da yalnız `failed` iş için **Yeniden dene** kullanılır.
2. Aynı job `attempt_count=0`, `pending`, progress 0 olur; source/version
   çoğalmaz.
3. Retryable worker hatası exponential delay ile yeniden queue edilir.
4. `max_attempts` aşılmış mesaj `POISON_MESSAGE` ile failed olur ve archive
   edilir. Önce error code, scanner/crawl/storage sağlığı ve allowlist
   incelenir; kör tekrar yapılmaz.

## Olay kontrolü

```sql
select id, source_id, status, progress, attempt_count, max_attempts,
       last_error_code, updated_at
from public.ingestion_jobs
where status in ('pending', 'processing', 'failed')
order by updated_at;
```

Bekleyen iş sayısı düşmüyorsa aşağıdaki salt okunur kontrolü yetkili veritabanı
oturumunda çalıştırın. İleri tarihli görünürlük süresi olan mesajlar kuyrukta
bulunur ve kayıp sayılmaz.

```sql
select count(*) as pending_without_message
from public.ingestion_jobs j
where j.status = 'pending'
  and not exists (
    select 1 from pgmq.q_knowledge_ingestion q
    where q.message->>'job_id' = j.id::text
  );
```

Eksik mesajı olan bir iş normal taramada bulunamaz. Önce doğru kurum, site,
kaynak ve sürümü doğrulayın. Arşivlenmiş, hiç denenmemiş bir taslak için
operatör iş satırını kilitleyip aynı transaction içinde aktif mesaj yokluğunu
tekrar kontrol edebilir. Yalnız mevcut iş, kaynak ve sürüm kimlikleriyle mesajı
yeniden oluşturup `queue_message_id` alanını güncelleyin. Eski sürüm, gelecek
tarihli tekrar, çalışan iş veya yayındaki kaynak için uygulamayın. Uygulama bu
onarımı kendiliğinden yapmaz.

Ham içeriği veya `chunks.content` alanını olay kaydına kopyalamayın. Tenant
izolasyon şüphesinde worker token'ını döndürün, worker endpoint'ini kapatın,
Storage RLS/grant ve source/job tenant anahtarlarını allow+deny pgTAP ile
yeniden doğrulayın.
