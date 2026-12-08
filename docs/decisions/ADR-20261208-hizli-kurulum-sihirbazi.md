# ADR-20261208: Hızlı kurulum sihirbazı

- Durum: Kabul edildi (kullanıcı onayı, 2026-12-08)
- Bağlam: Temsilcisi olmayan çalışma alanı "İlk temsilcinizi kurun" ile tek yola
  yönlenir. Kullanıcı ChatLab benzeri dört adımlı bir sihirbaz istedi (Bilgi ·
  Kişilik · Görünüm · Yayın), Genel/E-ticaret/Konaklama hatlarına göre değişen.

## Karar

- "Yeni temsilci oluştur" penceresi: Hızlı kurulum sihirbazı (önerilen,
  `/app/setup`) veya mevcut 8 adımlı Manuel kurulum (`/app/onboarding`).
- Sihirbaz durumu `public.assistant_setups` tablosundadır (site başına bir
  satır; hat, platform, web sitesi, başlatıcılar, işletme açıklaması, kurulum
  durumu). Yazma yalnız `start_assistant_setup`, `save_assistant_setup`,
  `mark_assistant_installed` RPC'leriyle; RLS üye okur, kimse doğrudan yazamaz.
- **Site okuma (seçenek B):** Domain doğrulama kuralı (P1.2) gevşetilmedi. Web
  sitesi adresi 30 günlük önizleme alanı ve önizleme anahtarı olarak kaydedilir;
  tarama alan adı doğrulanınca Bilgi sayfasından yapılır. Sitesi olmayan işletme
  metin/SSS ile başlar; metin onay bekler.
- **Öneriler:** LLM çağrısı yok. Ad, karşılama, başlatıcılar ve açıklama hatta
  göre hazır kalıplardır; kullanıcı düzenleyip kaydeder. Karşılama mesajı yapay
  zeka olduğunu söyler; kalıplarda fiyat/uygunluk vaadi yok.
- Mağaza ve rezervasyon platformu seçimi kaydedilir; doğrudan bağlantı
  "planlanıyor" olarak gösterilir.
- İşletme açıklaması bilgi kaynağı olarak kuyruğa alınır; onaylanınca temsilci
  kullanır. Sohbet başlatıcılar şimdilik yalnız denemede kullanılır; canlı
  widget'ta düğme olarak gösterimi planlanıyor.
- Deneme sohbeti mevcut taslak önizlemesini (`simulateAgentPreview`) kullanır.
- "Tamam, sitemde" kullanıcının beyanıdır; sistem kurulumu doğrulamış gibi
  gösterilmez. Canlıya alma alan adı doğrulama ve production anahtarı ister.

## Sonuçlar

- Geri alma: `assistant_setups` ve üç RPC yeni bir migration ile kaldırılabilir;
  sitelere dokunulmaz.
- Açık işler: başlatıcıların widget'ta gösterimi, doğrulanınca otomatik tarama,
  logo yükleme, platform bağlantıları.
