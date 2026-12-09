# ChatLab asistan menüsü – özellik envanteri

Kaynak: ChatLab paneli, `Cael Digital Asistanı` botu, E-commerce Free planı,
2026-12-09. Her ekran tarayıcıda açılıp sekme, alan, düğme ve boş durumlarıyla
çıkarıldı. ChatLab metinleri yalnız özellik listesi için kısaltıldı; kopya metin
yoktur.

Durum: **Var** = bizde çalışan karşılığı var · **Kısmen** = bir bölümü var ·
**Yok** = karşılığı yok. "Backend" sütunu eksik kısım için gerekeni yazar.
Gerçek backend'i olmayan özellik panelde "henüz bağlı değil" durumu ve sonraki
adımla gösterilir; çalışıyormuş gibi gösterilmez.

Menü sırası (ChatLab ile aynı): Genel bakış, Ayarlar, Ses, Bilgi (Training),
Arama widget'ı, Analiz, Sohbet kayıtları, Gelen kutusu, Potansiyel müşteriler,
Ekip, Bağlantılar, Test ve yayın, Tehlikeli bölge. ChatLab'daki "Shop" ve "API"
bu talebin listesinde yok; ayrı karar gerekir.

## 1. Genel bakış (Overview) – `/app/assistant`

| #   | Özellik                                                                 | Durum  | Backend / not                                                                        |
| --- | ----------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------ |
| 1.1 | Asistan durumu (aktif) + Duraklat                                       | Var    | Genel bakışta Duraklat / Sürdür (acil durdurma)                                      |
| 1.2 | Kopya oluştur (asistanı çoğalt)                                         | Yok    | Site + kurulum + sürüm kopyalama RPC'si, migration                                   |
| 1.3 | "Asistanı test et" kısayolu                                             | Var    | Sihirbazın test adımı                                                                |
| 1.4 | Öneriler listesi (mağazayı bağla, asistanı test et)                     | Kısmen | Genel bakışta kontrol listesi var                                                    |
| 1.5 | Etikete göre konuşmalar (çözüldü / bilmedi / insan istedi), 7 gün       | Var    | 7 gün sayıları; her sayı süzülmüş sohbet kayıtlarını açar                            |
| 1.6 | Bir bakışta: konuşma, mesaj, insan desteği istenen                      | Var    | Sohbet ve mesaj, son 7 gün                                                           |
| 1.7 | Bu ayki mesaj kredisi kullanımı                                         | Var    | Genel bakışta bu dönemin mesaj kullanımı ve plan                                     |
| 1.8 | Asistan ayrıntıları: model, plan, son güncelleme, eğitim boyutu, kimlik | Kısmen | Model, plan, son güncelleme var; eğitim karakter sayısı yok (toplama RPC'si gerekir) |

## 2. Ayarlar (Settings) – `/app/agent` + `/app/appearance`

ChatLab'da 15 alt sekme var.

| #    | Özellik                                                                                             | Durum  | Backend / not                                                                           |
| ---- | --------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------- |
| 2.1  | Görünüm: ad, alt başlık, avatar, renkler (başlık, mesaj, kullanıcı balonu)                          | Kısmen | Ad, alt başlık, vurgu rengi var; avatar ve ayrı renkler yok (storage + sites sütunları) |
| 2.2  | Görünüm: giriş yer tutucusu, sıfırlama ipucu                                                        | Yok    | sites sütunları + frame                                                                 |
| 2.3  | Küçültülmüş mod: ikon / çubuk / yazılı ikon, etiket satırları, kapatma çarpısı                      | Kısmen | Düğme yazısı var; mod seçimi yok. Loader 6 KiB sınırı riski                             |
| 2.4  | Konum sağ/sol, yukarı/yana kaydırma                                                                 | Var    | `save_widget_appearance`                                                                |
| 2.5  | Otomatik açılma (mobil/masaüstü, gecikme)                                                           | Yok    | Planlanan; loader bütçesi                                                               |
| 2.6  | İnsan benzeri mesajlaşma (balonlar arası gecikme)                                                   | Yok    | frame ayarı                                                                             |
| 2.7  | Karşılama balonu (masaüstü/mobil, gecikme), özel karşılama ekranı                                   | Yok    | Planlanan; loader bütçesi                                                               |
| 2.8  | Yazı tipi, mesaj boyutu, widget boyutu, büyüt düğmesi                                               | Yok    | sites sütunları + frame                                                                 |
| 2.9  | Gölge, bağlantıları yeni sekmede aç, alt bilgi metni, özel CSS                                      | Yok    | Özel CSS güvenlik riski; ayrı karar                                                     |
| 2.10 | Sohbet: karşılama mesajı, önerilen sorular                                                          | Var    | Kurulum sürümü + başlatıcılar                                                           |
| 2.11 | Sohbet: sesle giriş, sohbete devam, önerileri gizle, dinamik öneriler                               | Yok    | frame + agent                                                                           |
| 2.12 | Sohbet: puanlama ve olumlu/olumsuz mesaj metni                                                      | Kısmen | Puanlama var; metinler ayarlanamıyor                                                    |
| 2.13 | Sohbeti bağlantı olarak paylaşma                                                                    | Yok    | paylaşım belirteci tablosu                                                              |
| 2.14 | Rol ve davranış: hazır rol, özel rol, yanıt uzunluğu, şirket tanımı, istem önizlemesi               | Kısmen | Ton ve rol tanımı var; yanıt uzunluğu yok                                               |
| 2.15 | Aksiyonlar: AI destekli iletişim formu, X mesaj sonra form, sorun bildirimi, lead toplama tetikleri | Kısmen | Formlar ve tetikleyiciler (P2.4) var; tek listede değil                                 |
| 2.16 | İnsan iletişim formu: metinler, telefon alanı, bildirim e-postası, gelen kutusuna bilet             | Kısmen | Temsilciye devir var; e-posta bildirimi outbox'ta                                       |
| 2.17 | Lead toplama: alanlar, mesajlar, başta zorunlu form, e-posta bildirimi                              | Kısmen | Dönüşüm formları (P2.1) var                                                             |
| 2.18 | Canlı sohbet (operatör, çalışma saatleri)                                                           | Kısmen | Gelen kutusu devralma var; çalışma saatleri yok                                         |
| 2.19 | Diller: yanıt dili, ekip dili, çok dilli arayüz, çeviri düzenleme                                   | Yok    | çeviri tablosu + frame; büyük iş                                                        |
| 2.20 | Onay ve gizlilik: sohbet/destek/lead/canlı sohbet öncesi onay, giriş metni                          | Kısmen | Onay kaydı var (P3.4); 4 ayrı anahtar yok                                               |
| 2.21 | Formlar: çok adımlı form oluşturucu                                                                 | Var    | `/app/conversions`                                                                      |
| 2.22 | Güvenlik: izinli alan adları                                                                        | Var    | Alan adı doğrulama                                                                      |
| 2.23 | Güvenlik: hız sınırı, IP kara listesi, ülke filtresi, spam ve konu dışı filtre, ihlal günlüğü       | Kısmen | Hız sınırı var; kara liste ve günlük tablosu yok                                        |
| 2.24 | Model ve gelişmiş: model seçimi, bağlam boyutu, yaratıcılık, bot başına kredi sınırı                | Yok    | Model seçimi faturalamaya bağlı; ayrı karar                                             |
| 2.25 | Özetler ve hafıza: konuşma özeti, müşteri profili                                                   | Kısmen | Nitelendirme özeti var; hafıza yok                                                      |

## 3. Ses (Voice) – yeni sayfa

| #   | Özellik                                    | Durum  | Backend / not                                                                   |
| --- | ------------------------------------------ | ------ | ------------------------------------------------------------------------------- |
| 3.1 | Widget içinde gerçek zamanlı sesli konuşma | Kısmen | `voice_sessions` + transcript tabloları var (P6.2); ses sağlayıcısı bağlı değil |
| 3.2 | Ses modeli seçimi (sağlayıcı)              | Yok    | Sağlayıcı anahtarı + ayar tablosu                                               |
| 3.3 | Çok dilli ses                              | Yok    | Sağlayıcıya bağlı                                                               |

## 4. Bilgi (Training) – `/app/knowledge`

| #   | Özellik                                                                    | Durum  | Backend / not                                    |
| --- | -------------------------------------------------------------------------- | ------ | ------------------------------------------------ |
| 4.1 | Bağlantılar: site taraması, tek URL                                        | Var    |                                                  |
| 4.2 | Dosyalar                                                                   | Kısmen | `source_type 'file'` var; panel yüklemesi yok    |
| 4.3 | Soru-cevap (Q&A)                                                           | Kısmen | `source_type 'faq'` var; panel formu yok         |
| 4.4 | Metin                                                                      | Var    | Manuel metin                                     |
| 4.5 | Düzeltmeler (sohbet kayıtlarından yanıt düzeltme)                          | Kısmen | İyileştirmeler (P5.3) var; sohbetten kısayol yok |
| 4.6 | Optimize edici: bir mesajın hangi kaynakları kullandığı                    | Kısmen | Önizleme alıntıları var; ayrı araç yok           |
| 4.7 | Liste: seç, toplu yeniden eğit, toplu sil, sayfalama, karakter sayısı, dil | Kısmen | Tekli işlemler var; toplu işlem yok              |

## 5. Arama widget'ı (Search widget) – yeni sayfa

| #   | Özellik                                                                                           | Durum | Backend / not                                          |
| --- | ------------------------------------------------------------------------------------------------- | ----- | ------------------------------------------------------ |
| 5.1 | Kurulum: arama kutusu seçicileri (masaüstü, mobil, kapsayıcı), katman, kayma                      | Yok   | Ürün kataloğu gerekir; ChatLab'da da katalogsuz kapalı |
| 5.2 | Tetikleyiciler, sonuç kartları, yerleşim, dil, arayüz metinleri, katalog testi, JS geçersiz kılma | Yok   | Katalog + ayrı widget paketi                           |

## 6. Analiz (Analytics) – `/app/analytics`

| #   | Özellik                                                                      | Durum  | Backend / not                                                                     |
| --- | ---------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------- |
| 6.1 | Tarih aralığı                                                                | Var    |                                                                                   |
| 6.2 | Konuşma ve mesaj sayıları                                                    | Var    | Analizde sohbet istatistikleri kartı                                              |
| 6.3 | Olumlu/olumsuz puan, lead, canlı sohbet, insan desteği, API çağrısı sayıları | Kısmen | Puan, lead, insan desteği, bağlayıcı çağrısı var; canlı sohbet oturumu sayısı yok |
| 6.4 | AI içgörüleri sekmesi                                                        | Yok    | Model çağrısı; onaylı içerik kuralı                                               |

## 7. Sohbet kayıtları (Chatlogs) – `/app/conversations`

| #   | Özellik                                 | Durum  | Backend / not                  |
| --- | --------------------------------------- | ------ | ------------------------------ |
| 7.1 | Liste, tarih aralığı, etiket filtreleri | Var    |                                |
| 7.2 | Filtre paneli (sayaçlı)                 | Kısmen | Etiket çipleri var             |
| 7.3 | Konuşmadan bilet oluşturma              | Yok    | inbox RPC                      |
| 7.4 | Yanıtı düzeltme (eğitime ekleme)        | Yok    | İyileştirme önerisi RPC'si var |

## 8. Gelen kutusu (Inbox) – `/app/inbox`

| #   | Özellik                                                                           | Durum  | Backend / not                  |
| --- | --------------------------------------------------------------------------------- | ------ | ------------------------------ |
| 8.1 | Kaynaklar: iletişim formu, lead, canlı sohbet, e-posta (aktif/değil)              | Kısmen | Devir ve lead var; e-posta yok |
| 8.2 | AI'nin devrettiği: bilmedi, mutsuz müşteri, insan istedi (anahtar + 7 gün sayısı) | Kısmen | Etiketler var; anahtar yok     |
| 8.3 | Test bileti                                                                       | Yok    | inbox RPC                      |
| 8.4 | Görünen ad ayarı                                                                  | Yok    | profiles sütunu                |
| 8.5 | Kuyruk, döküm, sorumluluk, iç not                                                 | Var    | ChatLab'dan fazlası            |

## 9. Potansiyel müşteriler (Leads) – `/app/leads`

| #   | Özellik                          | Durum  | Backend / not   |
| --- | -------------------------------- | ------ | --------------- |
| 9.1 | Tarih aralığı, liste, boş durum  | Var    |                 |
| 9.2 | Lead toplama ayarlarına bağlantı | Kısmen | Formlar sayfası |

## 10. Ekip (Team) – yeni sayfa

| #    | Özellik                              | Durum  | Backend / not                                                       |
| ---- | ------------------------------------ | ------ | ------------------------------------------------------------------- |
| 10.1 | E-postayla davet, rol seçimi         | Kısmen | `create_organization_invitation` + `inviteMember` var; sayfa yok    |
| 10.2 | Üye listesi, rol değiştirme, çıkarma | Kısmen | `change_organization_member_role`, `remove_organization_member` var |
| 10.3 | Bekleyen davetler, geri alma         | Kısmen | `revoke_organization_invitation` var                                |
| 10.4 | Daveti kabul ekranı (`/invite/[id]`) | Kısmen | `acceptInvitation` var; sayfa yok                                   |

## 11. Bağlantılar (Connect) – yeni sayfa

| #    | Özellik                                                        | Durum  | Backend / not                                                      |
| ---- | -------------------------------------------------------------- | ------ | ------------------------------------------------------------------ |
| 11.1 | Genel CRM, takvim, webhook bağlantısı                          | Kısmen | `connector_configs` + `configure_connector` var; panel listesi yok |
| 11.2 | Mağaza bağlantıları (WooCommerce, Shopify, Ecwid, XML akışı …) | Yok    | Her biri için OAuth/anahtar + katalog senkronu                     |
| 11.3 | E-posta gelen kutusu, Freshdesk                                | Yok    | Posta sağlayıcısı                                                  |
| 11.4 | Özel API entegrasyonu                                          | Kısmen | Webhook bağlayıcı                                                  |

## 12. Test ve yayın (Test & Deploy) – yeni sayfa

| #    | Özellik                                               | Durum | Backend / not                                                                                                    |
| ---- | ----------------------------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------- |
| 12.1 | Asistanı test etme (widget / çerçeve)                 | Var   | Sihirbazın test adımı                                                                                            |
| 12.2 | Kurulum kodu ve kopyalama                             | Var   | `embedSnippet`                                                                                                   |
| 12.3 | Platform rehberleri (HTML, WordPress, Shopify …)      | Var   | `installGuides`                                                                                                  |
| 12.4 | Talimatları e-postayla gönder                         | Yok   | E-posta gönderimi                                                                                                |
| 12.5 | Paylaşılabilir test bağlantısı + QR kod               | Yok   | Widget yalnız doğrulanmış alan adında açılır; barındırılan test sayfası için belirteçli izin + migration gerekir |
| 12.6 | Mesajlaşma kanalları (WhatsApp, Messenger, Instagram) | Yok   | Kanal sağlayıcıları                                                                                              |

## 13. Tehlikeli bölge (Danger Zone) – yeni sayfa

| #    | Özellik                   | Durum | Backend / not                                                   |
| ---- | ------------------------- | ----- | --------------------------------------------------------------- |
| 13.1 | Konuşma saklama süresi    | Var   | `retention_policies.conversation_days` + `set_retention_policy` |
| 13.2 | Tüm konuşmaları şimdi sil | Yok   | Sahip yetkili, onay metinli toplu silme RPC'si + migration      |
| 13.3 | Lead saklama süresi       | Yok   | `retention_policies` sütunu + migration                         |
| 13.4 | Tüm lead verisini sil     | Yok   | Toplu silme RPC'si                                              |
| 13.5 | E-posta saklama ve silme  | Yok   | E-posta kanalı yok                                              |
| 13.6 | Asistanı silme            | Yok   | Site silme RPC'si; geri alınamaz                                |

## Özet

- Toplam **80** özellik satırı (yakın alt maddeler tek satırda toplandı).
- **Var: 20 · Kısmen: 30 · Yok: 30** (2. grup sonrası; ilk durum 16 / 34 / 30).
- "Yok" olan 30 satırın tamamı yeni backend (migration, RPC veya sağlayıcı)
  ister. "Kısmen" olanların çoğunda backend hazır; eksik olan panel ekranıdır.
- 9 satır bir dış sağlayıcı veya hesap gerektirir: ses (3.1–3.3), mağazalar
  (11.2), e-posta (11.3, 12.4, 13.5), mesajlaşma kanalları (12.6), model seçimi
  (2.24).

## Önerilen sıra

1. **Menü + Ekip + Tehlikeli bölge + Test ve yayın**: backend hazır veya küçük
   (davet RPC'leri, saklama politikası, kurulum kodu). Eksikler için tek
   migration (lead saklama, onaylı toplu silme).
2. **Ses, Arama widget'ı, Bağlantılar**: dürüst "henüz bağlı değil" sayfaları;
   Bağlantılar'da mevcut CRM/takvim/webhook bağlayıcıları listelenir.
3. **Genel bakış** kartları ve **Analiz** sayaçları (mevcut olaylardan).
4. **Bilgi**: dosya ve soru-cevap formu, toplu işlemler, optimize edici.
5. **Sohbet kayıtları / Gelen kutusu**: bilet oluşturma, düzeltme, kaynak
   anahtarları.
6. **Ayarlar** alt sekmeleri: görünüm genişletmesi (loader bütçesi kararı),
   sohbet davranışı, onay anahtarları, güvenlik kara listesi.
7. Dış hesap isteyenler: ses sağlayıcısı, mağazalar, e-posta, kanallar, model
   seçimi.
