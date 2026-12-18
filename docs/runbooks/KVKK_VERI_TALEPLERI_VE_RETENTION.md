# KVKK veri talepleri, retention ve destek erişimi (P3.4)

## Ortam

- `RETENTION_WORKER_TOKEN`: en az 32 rastgele byte. Yalnız sunucuda tutulur,
  browser'a verilmez.
- Zamanlayıcı günde bir kez şu isteği yapar:

```
POST /api/internal/privacy/retention
Authorization: Bearer <RETENTION_WORKER_TOKEN>
```

Run key `daily:YYYY-MM-DD` (UTC) olur. Aynı gün yeniden çağrılırsa kayıtlı sonuç
döner (`replayed`). Yanlış token 404 döner.

## Erişim / dışa aktarma talebi

1. Owner veya admin `/app/privacy` sayfasında "Access and export" türünü seçer.
   Kişinin e-postasını veya telefonunu ya da konuşma kimliğini girer. İletişim
   bilgisi yalnız hash olarak saklanır. Son tarih 30 gündür.
2. Kimlik doğrulanır: e-posta onayı, telefon onayı, kimlik belgesi veya hesap
   sahibi. Doğrulanamazsa talep `identity_not_verified` nedeniyle reddedilir.
3. "Download export (JSON)" talebi tamamlar ve `cael.subject-export.v1`
   dosyasını indirir.
4. Gerekirse en fazla 7 gün geçerli, 3 indirmelik imzalı bir bağlantı
   oluşturulur. Bağlantı bir kez gösterilir ve yalnız doğrulanmış kişiyle
   paylaşılır. Yanlış kişiye gittiyse hemen "Revoke" ile iptal edilir.

### Konuşmadan oluşturulan SSS düzeltmeleri

Doğrudan indirmede ve imzalı bağlantıda `knowledge_corrections` dizisi
ziyaretçinin konuşmalarına bağlı düzeltmeleri içerir. Her kayıtta konuşma ve
mesaj kimliğiyle birlikte `source` altında SSS adı ve sürümleri bulunur. İşleme
öncesi metin `input_text` alanında, işlenmiş içerik sıralı `chunks`
dizisindedir. Kayıt yoksa dizi boştur.

## Silme talebi

1. "Erasure" talebi açılır ve kimlik doğrulanır.
2. "Type ERASE" onayıyla silinir. Önce Storage dosyaları kaldırılır. Bir dosya
   kalırsa veritabanında hiçbir şey silinmez. Hata mesajı görünür ve işlem
   tekrar denenir.
3. Sonuçtaki `External lead links` veya `External appointments` sayısı 0'dan
   büyükse bağlı CRM veya takvimdeki kayıtlar için ilgili işleyene silme
   bildirimi manuel olarak gönderilir.
4. Talep kaydı yalnız sayımlarla kalır. Kapanan talepler 1095 gün sonra
   retention ile silinir.

Silme sonucunda `knowledge_corrections` ve `knowledge_sources` sayılarını
kontrol edin. Konuşmaya bağlı SSS, temsilci sürümlerinden çıkarılır ve
sürümleri, belgeleri, parçaları ve eğitim işleriyle birlikte silinir. Saklama
süresi dolan konuşmalarda da aynı kural geçerlidir. Önceden verilmiş imzalı
bağlantılar güncel veriyi okur. Daha önce indirilmiş kopyalar geri alınamaz.

Eski silmelerde konuşma ve mesaj bağlantıları kopmuş düzeltmeler için otomatik
kişi eşlemesi yapılamaz. Kurum ve site içinde kaynağın kökenini ayrıca
doğrulayın. Yalnızca benzer soru metnine dayanarak kayıt silmeyin.

## Retention politikası

Varsayılanlar: konuşmalar ve formlar 365, pasif ziyaretçiler 365, analitik
olaylar 400, widget oturumları 30, denetim kayıtları 730, kapanmış talepler 1095
gün. Sınırlar veritabanı tarafından zorlanır. Yeni politika bir sonraki günlük
koşuda uygulanır.

## Destek erişimi

1. Platform operatörü destek kullanıcısını SQL ile ekler:
   `insert into private.platform_support_staff (user_id) values (...)`.
2. Tenant owner veya admin'i `/app/privacy` sayfasında kullanıcı kimliği,
   gerekçe ve 1-72 saatlik süreyle erişim verir.
3. Destek `support_read_conversation(org, conversation)` ile okur. Her okuma
   `support.conversation_read` denetim kaydı üretir. İş bitince erişim iptal
   edilir.

## Kontroller

- Denetim: `audit_events` içinde `privacy.*` ve `support.*` eylemleri. Metadata
  iletişim bilgisi içermez (`private.is_safe_audit_metadata`).
- Loglar: uygulama loglarında token, e-posta veya telefon bulunmaz. E2E bunu
  `test-results/server/harness.log` üzerinde doğrular.
- Hukuki metinler: `/kvkk` ve `/ai-disclosure` "avukat kontrolü bekleyen
  taslak"tır. Onaydan sonra taslak uyarısı ve `noIndex` kaldırılır, sürüm
  güncellenir ve gizlilik sayfasından bağlantı verilir.
