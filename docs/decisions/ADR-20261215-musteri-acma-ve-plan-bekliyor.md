# ADR-20261215: Müşteriyi personel açar, plan atanana kadar "plan bekliyor"

- Durum: Kabul edildi (kullanıcı kararı, 2026-12-15)
- İlgili: P3.3 faturalama, P7.1 yönetim paneli, P7.2 plan ve fiyat yönetimi

## Bağlam

Sistem testinde dört kritik bulgu çıktı:

1. Kayıt yolu yoktu. `/start-free` yalnız bir talep formuydu ve webhook bağlı
   değildi. Kuruluş açan bir RPC ya da yönetim ekranı da yoktu.
2. Davet bağlantısı oturumu URL parçasında (`#access_token`) taşıyordu. Sunucu
   bunu göremediği için davetli kişi `/login`'e düşüyordu. Şifresi olmadığı için
   de sıkışıp kalıyordu.
3. Her yeni kuruluş tetikleyiciyle limitsiz `manual_default` planına `active`
   olarak bağlanıyordu. Cael'de ücretsiz paket olmadığı hâlde bu, fiilen
   ücretsiz ve limitsiz kullanım demekti.
4. Giriş formu "Şifre tekrar" istiyordu.

## Karar

- **Hesabı Cael personeli açar.** Bunun yolu `platform_create_customer`
  fonksiyonudur. Bu işlem kuruluşu ve 7 gün geçerli bir **sahip** davetini
  oluşturur. Yalnız yönetici ve faturalama personeli, iki adımlı doğrulamayla ve
  gerekçe yazarak yapabilir. Personel işlem kaydına e-posta adresi yazılmaz.
  Davet e-postasını panel, sunucuda service role ile gönderir. Adres zaten
  kayıtlıysa bağlantı ekranda gösterilir ve elle iletilir.
- **Yeni kuruluşun aboneliği `pending` başlar.** Bu sürede panel, kurulum
  sihirbazı, kaynak ekleme ve önizleme açıktır. Canlı ziyaretçi mesajı
  (`message` ölçümü) ise reddedilir. `widget_post_message_metered` bu durumda
  konuşmayı `billing_inactive` nedeniyle insana devreder: mesaj gelen kutusuna
  düşer ve model yanıt vermez. Mevcut kuruluşların durumu değişmez.
- **Plan atanınca etkinleşir.** Bunu `platform_activate_subscription` yapar.
  Yalnız `pending` durumundaki bir abonelikte çalışır.
  `change_subscription_plan` üzerinden fiyatı kilitler, dönemi etkinleştirme
  ayından başlatır ve Cael işlem kaydına yazar.
- `organization_invitations.role` artık `owner` değerini kabul eder. Müşteri
  tarafındaki `create_organization_invitation` ise `owner`'ı reddetmeye devam
  eder; sahip davetini yalnız personel oluşturabilir.
- **Giriş tek şifre alanıdır.** "Şifre tekrar" yalnız yeni şifre belirlenirken
  sorulur: `/auth/set-password`, en az 8 karakter, en fazla 72 bayt, sunucuda
  yeniden doğrulanır.
- **Davet akışı** şu sırayla ilerler:
  - Bağlantı `/invite/<id>` adresine gelir.
  - Oturum yoksa `/auth/confirm` sayfası URL parçasındaki oturumu tarayıcıda
    kurar.
  - Davet ya da şifre sıfırlama bağlantısıysa `/auth/set-password` açılır.
  - Ardından daveti kabul ekranı gelir.
  - Başka bir kullanıcı açıkken gelen bağlantı da `/auth/confirm`'e iletilir.

## Sonuçlar

- Ajans şablonundan klonlanan müşteri çalışma alanları da `pending` başlar.
  Personel bunları da tek tek etkinleştirmelidir.
- `manual_default` iç planı hâlâ limitsizdir. Etkinleştirmede seçilebilir, ama
  bu seçim personel kararıdır ve işlem kaydına yazılır.
- `/app/plans` ve `/pricing` sayfalarındaki eski statik "Build · Ücretsiz" metni
  bu kararla çelişir. Ayrı bir iş olarak kaldırılacak.
- Geri alma: yeni bir migration ile `create_default_subscription` yeniden
  `active` yazar, iki `platform_*` fonksiyonu kaldırılır, `consume_entitlement`
  ve `check_entitlement` P3.3 tanımına döner. Check kısıtlarında `pending` ve
  `owner` değerleri zararsızdır, kalabilir.
