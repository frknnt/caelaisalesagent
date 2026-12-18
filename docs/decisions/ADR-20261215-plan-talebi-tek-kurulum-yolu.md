# ADR-20261215 - Plan talebi, tek kurulum yolu ve otomatik kurulum doğrulaması

- Durum: Kabul edildi (kullanıcı kararları, 2026-12-15)
- İlgili: `ADR-20261215-musteri-acma-ve-plan-bekliyor.md`,
  `ADR-20261215-plan-fiyat-ve-ek-paket-yonetimi.md`,
  `ADR-20261208-hizli-kurulum-sihirbazi.md`,
  `ADR-20261205-onboarding-wizard-ve-template-pack.md` (kontrol listesi kısmı
  bununla yerini sihirbaza bırakır).

## Bağlam

Sistem testi, ücretsiz plan olmayan üründe hâlâ "Ücretsiz başla" vaatleri,
statik bir fiyat kataloğu, iki ayrı kurulum yolu (sihirbaz ve sekiz adımlı
kontrol listesi), sahibin elle "Tamam, sitemde" diyerek kurulumu işaretlemesi,
İngilizce auth e-postaları ve şifre yenileme bağlantısının olmaması gibi
tutarsızlıklar buldu.

## Kararlar

1. **Yayında plan yoksa teklif.** `/pricing` ve `/app/plans` yalnız yayındaki
   katalogdan okur; katalog boşsa "Teklif isteyin / Demo planlayın" gösterilir.
   Statik katalog (`data/pricing.ts`) silindi. 0 fiyat "Özel teklif" görünür.
2. **Site çağrısı "Demo planla".** "Ücretsiz başla" ifadeleri kaldırıldı;
   `/start-free` formu demo/teklif talebi olarak kaldı.
3. **Plan değişikliği talep olarak.** Müşteri (sahip/yönetici)
   `request_plan_change` ile talep açar; kuruluş başına tek açık talep, yenisi
   eskisini geri çeker. Personel (yönetici/faturalama, MFA, gerekçe)
   `platform_decide_plan_request` ile onaylar veya reddeder; onay bekleyen
   abonelikte etkinleştirir, aktifte planı değiştirir. Her adım denetlenir.
4. **Deneme günleri kaldırıldı** (form ve gösterim); kolon veritabanında kalır.
5. **İç plan gizli.** `manual_default` atama listelerinde yoktur; müşteriye adı
   "Özel plan" görünür (`customerPlanName`).
6. **Abonelik ve Planlar ayrı sayfa.** Abonelik: plan, kullanım, dönem, ek
   paket, talep durumu. Planlar: katalog ve talep düğmesi.
7. **Görüntüleyici gelen kutusunu görmez**; menüde yok, adresle gelince "Bu
   sayfa için yetkiniz yok".
8. **Tek kurulum yolu: sihirbaz.** `/app/onboarding` `/app/setup`'a yönlenir;
   "Manuel kurulum" seçeneği ve kontrol listesi sayfası kaldırıldı. Sektör
   paketleri Kişilik adımında isteğe bağlı "Hazır paketle başla" bölümüdür
   (paket bilgisi onay bekler; form ve anlık sonuç yayınlanır). Veritabanındaki
   `start_onboarding`/`publish_onboarding` silinmedi (append-only).
9. **Açık "Yayınla" adımı.** Son adım: Dene → Yayınla (gerçek durumdan özet:
   onaylı kaynak sayısı, kurulum kodu) → Sitenize ekleyin. Kontroller
   yayınlamayı engellemez, eksikleri gösterir.
10. **"Kuruldu" yalnız widget yüklenince.** Migration
    `20261215162000_setup_installed_on_first_load.sql`: sitenin ilk
    `widget_sessions` satırı (izinli alan adı + geçerli anahtar) kurulumu
    `installed` yapar; sonraki yüklemeler zamanı değiştirmez. Elle işaretleme
    (`mark_assistant_installed`) tarayıcıdan geri alındı. Sayfa "Kurulum
    bekleniyor" gösterir ve 10 sn'de bir (sekme görünürken) kendini yeniler.
11. **Türkçe auth e-postaları repoda.** `supabase/templates/*` ve `config.toml`;
    production'a yükleme kullanıcıdadır
    (`docs/runbooks/AUTH_EPOSTA_SABLONLARI.md`). "Şifremi unuttum" eklendi;
    yanıt hesap olsun olmasın aynıdır, e-posta log'a yazılmaz.
12. **Stok sayaçları AFTER INSERT.** `on conflict do nothing` ile atlanan
    satırlar artık faturalanmaz; birikmiş sapma tek seferlik `adjustment`
    satırıyla düzeltildi (`20261215160000`).
13. **Çalışma alanı olmayan kullanıcı** yalnız gerçek panel sayfalarında
    "çalışma alanı yok" ekranını görür; bilinmeyen ve test yolları 404 kalır.
    Proxy genel `x-cael-pathname` başlığını yazar (standart derlemede test izi
    yok).

## Sonuçlar

- Plan, fiyat ve kota kararları deterministik sunucu fonksiyonlarındadır;
  müşteri yalnız talep eder.
- Kontrol listesinin "önizleme kanıtı" zorunluluğu artık yayın için şart
  değildir; sihirbazdaki deneme önizlemesi bilgilendiricidir. Geri almak için
  yeni migration ile `mark_assistant_installed` yetkisi geri verilebilir ve
  `/app/onboarding` sayfası git geçmişinden döndürülebilir.
- Yerel test kuruluşları silinemedi: denetim, kullanım defteri ve abonelik
  tabloları kuruluş silmeyi kasıtlı olarak kısıtlar. Tam temizlik yalnız yerel
  `supabase db reset` ile olur.
