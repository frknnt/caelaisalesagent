# ADR-20261208: "Asistanınız ne için?" hat seçimi

Durum: Kabul edildi (kullanıcı onayı, 2026-12-08). P3.5 onboarding'in
uzantısıdır; P3.5 durumu ve `NEXT_TASK` değişmedi.

## Bağlam

Kullanıcı, kayıttan sonra işletme türünü soran ve panelin buna göre şekillendiği
bir seçim ekranı istedi (rakipteki Universal / E-commerce / Hospitality modalı
örnek gösterildi). Ürün bugün yalnız onaylı bilgi kaynaklarıyla yanıt,
form/nitelendirme, insana devir ve genel CRM / takvim / webhook bağlantısı
sunuyor. Mağaza ve rezervasyon sistemi entegrasyonları yok; P6.2 ticaret
aksiyonları yalnız harness/fake adaptörde.

## Karar

- **Üç hat:** `universal` (Genel), `ecommerce` (E-ticaret), `hospitality`
  (Konaklama). Tanımlar `lib/workspace/assistant-line.ts` içinde kodda durur.
- **Saklama org düzeyinde.** Append-only migration
  `20261208120000_assistant_line_choice.sql`, `organizations` tablosuna
  `assistant_line` (check: üç değer, null = henüz seçilmedi) ve
  `assistant_line_set_at` ekler. Okuma mevcut org RLS'i ile olur.
- **Yazma yalnız RPC.** `set_assistant_line` (security definer, owner/admin)
  değeri yazar ve her değişikliği `audit_events` içine önceki değerle kaydeder.
  `organizations` tablosunun P0.2'deki tablo düzeyindeki update grant'i
  korunduğu için `private.guard_assistant_line` trigger'ı `authenticated` /
  `anon` rolünün bu iki sütunu doğrudan değiştirmesini reddeder (42501).
- **İlk giriş.** `/app` açılışında seçim boşsa ve kullanıcı owner/admin ise
  native `<dialog>` açılır. Esc / kapat düğmesi seçimi erteler; Özet'te
  hatırlatma kartı kalır ve sonraki ziyarette soru yeniden sorulur. Diğer roller
  soruyu görmez; panel Genel düzende açılır.
- **Sonradan değişiklik:** Hesap › İşletme türü (`/app/business`).
- **Panelde değişenler:** Özet'te hatta özel üç önerilen adım (yalnız var olan
  sayfalara bağlanır), entegrasyon kataloğu ve İşletme türü sayfasında şablon
  paketleri. Var olmayan özellik için menü sayfası açılmaz.
- **Dürüstlük kuralı:** Her yetenek ve entegrasyon `available` veya `planned`
  etiketlidir. Mağaza, katalog ve rezervasyon sistemleri `planned`'dır;
  "Destekleniyor" yalnız ürünün o bağlantı türünü sunduğunu söyler, çalışma
  alanının bağladığını iddia etmez. Plan adı `data/pricing.ts` satırından
  okunur.
- **Fiyat/plan değişmez.** Hatta özel fiyat yok; "ücretsiz başlar, kredi kartı
  gerekmez" notu `data/pricing.ts` içindeki Build planından üretilir. Hat seçimi
  entitlement veya billing'e dokunmaz.
- **Şablon paketleri:** Genel hat mevcut dört P3.5 paketini önerir. E-ticaret ve
  Konaklama için paket "planlanıyor" olarak gösterilir; eklemek
  `onboarding_runs` kısıtını ve P2.5 sonuç taksonomisini genişleten ayrı bir iş
  gerektirir.

## Sonuçlar

- Seed, Tenant A/B için `universal` yazar; böylece ilgisiz E2E paketleri
  diyalogla karşılaşmaz. Hat E2E'si kendi durumunu kurar ve geri bırakır.
- Ajans hesabında siteye özel hat gerekirse ayrı sütun/tablo ile eklenir.
- Geri alma: yeni append-only migration ile RPC grant'i kapatılır; UI
  `lineOrDefault` sayesinde Genel düzene döner. Sütunlar ve audit kayıtları
  silinmez.

## Ek karar: fiyatsız plan iskeleti (2026-12-08)

- Hat seçildikten sonra ilk giriş diyaloğu `/app/plans` sayfasına geçer
  (yönlendirme server action'da, yalnız sabit `/app/plans` hedefi kabul edilir).
  Sayfa Hesap › Planlar sekmesinden de açılır.
- Yapı `lib/workspace/plan-catalog.ts` içindedir: hat başına Build / Team /
  Scale teklifleri, ek paketler ve dönem seçimi. Tüm tutarlar ve deneme süreleri
  `null`'dır; kullanıcı fiyat vermediği için rakam uydurulmaz. Kartlar
  `data/pricing.ts` içindeki plan ifadesini ("Ücretsiz", "Özel teklif"), limit
  satırlarını ve özellikleri gösterir. Ek paketler billing metriklerine
  (`message`, `storage`, `seat`, `site`, `connector`) bağlıdır ve fiyatları
  yokken "Yakında" görünür; satın alma düğmesi yoktur.
- Aylık/yıllık seçici yalnız en az bir planda iki tutar da girildiğinde görünür.
  Tutarlar yalnız gösterimdir; billing ve entitlement otoritesi değişmez.
- Fiyatlar geldiğinde yalnız `planOffers` / `addOnGroups` alanları doldurulur;
  satın alma akışı ayrı bir iştir.
