# ADR: Plan, fiyat ve ek paket yönetimi (P7.2)

Durum: **Kabul edildi** (kullanıcı kararları, 2026-12-15).

## Bağlam

Paket fiyatları ve özellikleri kodda (`data/pricing.ts`, `lib/workspace/plan-catalog.ts`)
duruyordu; veritabanında yalnız plan adı ve limitleri vardı. Cael personeli fiyat,
özellik veya ek paket değiştiremiyordu ve site, müşteri paneli ile limitler üç ayrı
kaynaktan besleniyordu.

## Kullanıcı kararları

| Konu | Karar |
|---|---|
| Fiyat değişince mevcut müşteri | Eski fiyattan devam eder; yeni fiyat yalnız yeni atamalara uygulanır |
| Hatlar | Genel, E-ticaret ve Konaklama için tek fiyat listesi |
| Para birimi | Yalnız TL |
| KDV | Fiyatlar KDV hariç gösterilir |
| Yıllık fiyat | Her plana elle girilir; boşsa yıllık seçeneği görünmez |
| "Özel teklif" | Kalkar; yayındaki her plan rakamla görünür (0 TL "Ücretsiz") |
| Müşteriye özel paket | Gizli plan: sitede görünmez, yalnız atanan müşteriye |
| Ek paket alma | Müşterinin sahibi/yöneticisi anında açar; yalnız o fatura dönemi geçerli |
| Korumalar | Fiyat onayı kaydedilir; aylık üst sınırı aşan alım Cael onayına düşer; her alım "faturalanacak" listesine girer |

## Karar

- **Tek kaynak veritabanıdır.** Site ve müşteri paneli fiyatı yalnız `public_plan_catalog()`
  RPC'sinden okur; model veya kod fiyat üretmez. Yayında plan yoksa eski metinler görünür.
  Şema sözleşmesi gereği anon hiçbir fonksiyonu çalıştıramaz: fiyat sayfası kataloğu
  sunucuda service role ile okur (secret tarayıcıya çıkmaz), panel üye oturumuyla okur.
- `billing_plans` tablosuna `visibility` (`public`/`hidden`), `recommended`, `sort_order`
  eklenir. Gizli planlar RLS ile yalnız o plana abone tenant'a görünür.
- Pazarlama metni `private.plan_catalog`'da, fiyatlar `private.plan_prices`'ta (kuruş,
  TRY, yalnız ekleme; yeni fiyat eskisini `superseded_at` ile kapatır).
- **Fiyat kilidi:** `billing_subscriptions.plan_price_id`. Plan ataması o anki fiyatı
  kilitler; plan fiyatı değişince mevcut abonelik eski kayıtta kalır.
- **Limitler sürümlenmez:** plan limiti değişince o plandaki herkese uygulanır; panel
  etkilenecek müşteri sayısını gösterir. Tek müşteriye fark için özel limit veya gizli plan.
- **Ek paketler:** tanım `private.billing_addons`'ta; alım `public.billing_addon_purchases`
  (tenant okur, yazma yalnız RPC). `private.effective_entitlement` aktif ve dönemi geçerli
  alımların miktarını uyarı ve sert limite ekler. Dönem bitince miktar kendiliğinden düşer;
  kullanıcı/site silinmez, yalnız yenisi eklenemez.
- **Üst sınır:** `private.billing_settings.addon_monthly_cap` (varsayılan 3). Dönemdeki
  aktif+bekleyen alım sayısı sınıra ulaştıysa yeni alım `pending` olur ve limit açılmaz.
- **Fiyat onayı:** müşteri ekranda gördüğü fiyatı gönderir; güncel fiyattan farklıysa alım
  reddedilir (`addon_price_changed`). Onay zamanı ve fiyat alım kaydında saklanır.
- Yönetim yazmaları (`platform_*`) yalnız `platform_admin` ve `platform_billing` rollerinde,
  MFA ile, gerekçe koduyla Cael kaydına yazılır. Müşteriye bağlı olanlar müşterinin
  denetim kaydına da düşer.

## Sınırlar ve sonraki adımlar

- Ödeme sağlayıcısı yok; fatura elle kesilir ve panelde "faturalandı" işaretlenir.
- Yeni plan tüm limitleri "sınırsız" olarak başlar ve gizli oluşturulur; yayınlamadan önce
  limitler girilmelidir.
- Taslak/yayın sürümü yok: yayındaki planın metni kaydedildiği anda siteye yansır.
- API rolleri pg-safeupdate ile çalışır; WHERE'siz UPDATE reddedilir (ek paket üst sınırı
  bu yüzden `20261215100100` ile düzeltildi). pgTAP bu kütüphaneyi yükleyemediği için
  bu sınıf hata yalnız E2E'de yakalanır.

## Geri alma

Yeni migration ile `effective_entitlement` ve `change_subscription_plan` önceki tanımına
döner, `platform_*` plan/ek paket fonksiyonları ve yeni tablolar kaldırılır; site ve panel
kod içi metinlere döner.
