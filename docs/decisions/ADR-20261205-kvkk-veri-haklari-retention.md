# ADR-20261205: KVKK veri hakları, retention ve destek erişimi

## Bağlam

P3.4 KVKK erişim ve silme taleplerinin kanıtlı bir akışla tamamlanmasını,
retention'ın tekrarlanabilir (idempotent) bir işle uygulanmasını ve platform
desteğinin müşteri verisine yalnız denetimli bir pencereyle ulaşmasını istiyor.
Silme, tenant izolasyonunu bozmamalı. Kanıt kaydı kişisel veri içermemeli.

## Karar

- **Envanter tablo.** `private.personal_data_inventory`, kişisel veri taşıyan
  her tabloyu `delete`, `anonymize` veya `retain_no_pii` olarak sınıflar. pgTAP,
  kişisel veri sütunu taşıyan yeni bir tablonun envantere eklenmeden geçmesini
  engeller.
- **Talep kaydı.** `data_subject_requests` iletişim bilgisini hiç saklamaz,
  yalnız `sha256(org:normalize(contact))` olarak saklar. Son tarih alındıktan
  sonra 30 gündür. Durumlar: alındı, doğrulandı, tamamlandı, reddedildi.
  Doğrulama yöntemi ve ret nedeni kapalı listelerden seçilir. Sonuç yalnız sayım
  haritasıdır (`private.is_count_map`).
- **Silme sırası.** `private.erase_subjects`, eşleşen ziyaretçi, konuşma, form,
  sonuç, qualification, connector ve widget session kayıtlarını açık bir sırayla
  ve her ifadede `organization_id` filtresiyle siler. Connector tablolarındaki
  RESTRICT FK'lar bu sırayı gerektirir. Analitik olaylar silinmez: `session_id`
  oturum başına yeni rastgele bir UUID'ye çevrilir ve `lead_id` boşaltılır.
  Böylece sayımlar ve oturum içi yolculuk anonim olarak korunur.
- **Önce Storage.** Yüklenen dosyalar Storage API ile silinir. Veritabanı
  silmesi, talep kapsamında dosya kaldığı sürece `storage_objects_remaining` ile
  reddedilir (fail closed). Dosya listesi yetkili kullanıcının oturumuyla, silme
  servis anahtarıyla yapılır.
- **Dışa aktarma bağlantısı uygulama düzeyinde imzalı.** Token 32 rastgele
  byte'tır ve veritabanında yalnız SHA-256 hash'i tutulur. Bağlantı en fazla 7
  gün geçerlidir ve 3 indirmeyle sınırlıdır. Her indirme denetlenir. Token URL
  fragment'ında taşınır ve POST gövdesiyle gönderilir. Bu yüzden erişim
  loglarına, tarayıcı geçmişine ve referrer başlıklarına düşmez. Storage signed
  URL kullanılmadı: dışa aktarma bir veritabanı görünümüdür, dosya değildir.
  Ayrıca storage-api yerel ve CI stack'inde çalışmaz.
- **Retention.** `run_retention(run_key)` yalnız servis rolüne açıktır.
  Organizasyon başına advisory lock alır ve aynı `run_key` için kayıtlı sonucu
  tekrar oynatır (`replayed: true`). Gelecekteki kesim zamanı reddedilir.
  Politika tenant'a özgüdür ve sınırları veritabanı check'leriyle korunur.
- **Destek erişimi.** Platform destek personeli `private.platform_support_staff`
  listesinde operatör tarafından tutulur. Tenant sahibi veya yöneticisi en fazla
  72 saatlik, gerekçeli bir pencere verir. Destek yalnız
  `support_read_conversation` ile okur ve her okuma `support.conversation_read`
  olarak denetlenir. `is_organization_member` genişletilmedi. Böylece mevcut RLS
  politikaları desteğe hiçbir satır açmaz.
- **Consent ledger.** Ayrı bir tablo yerine, mevcut izin kaynaklarının
  (`visitor_consents`, form `consent_receipts`, sonuç teslim izni) amaç, metin
  sürümü, zaman ve kaynak alanlarını birleştiren salt okunur bir fonksiyondur.
- **Yetki.** Yeni `privacy:manage` izni yalnız owner ve admin rollerindedir.
  Bütün RPC'ler bu rolü veritabanında `private.require_privacy_officer` ile
  yeniden doğrular.

## Alternatifler

- Kişi bazlı ayrı bir "subject" tablosu: mevcut veride güvenilir bir eşleme
  anahtarı yok. İletişim bilgisi serbest metinde de geçiyor.
- Analitik olayları silmek: ürün metrikleri bozulur. Anonimleştirme KVKK m. 7
  kapsamında yeterli kabul edildi (hukuki teyit bekliyor).
- Silmeyi ON DELETE CASCADE'e bırakmak: RESTRICT FK'lar kırılır ve sıra
  denetlenemez.
- Storage signed URL veya e-posta ile dosya gönderimi: storage-api yerelde yok.
  E-posta kanalı da P3.4 kapsamında değil.

## Sonuçlar ve riskler

- Harici CRM'e aktarılmış kayıtlar Cael'den silinemez. Silme sonucu bunların
  sayısını raporlar ve işleyen bildirimi runbook'taki manuel adımdır.
- Serbest metin eşleşmesi tam e-posta veya en az 7 haneli tam telefon ister.
  Farklı yazılmış iletişim bilgileri kaçabilir. Görevli eşleşen kayıt sayısını
  görür ve gerekirse konuşma kimliğiyle ek talep açar.
- Silme geri alınamaz. Geri alma yolu yalnız veritabanı yedeğidir. Migration
  append-only'dir. Geri dönüş yeni bir migration'la yapılır.
- Hukuki metinler "avukat kontrolü bekleyen taslak" olarak yayında ve
  `noindex`'tir.
