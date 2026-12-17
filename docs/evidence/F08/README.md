# Denetim F08 kanıtı: yanıt kredisi ve model çarpanı

Karar: `docs/decisions/ADR-20261216-yanit-kredisi-ve-model-carpani.md`. Ücretli
API çağrısı yapılmadı. Model yolu demo ve sahte adaptörle denendi.

## Veritabanı

- Migration: `supabase/migrations/20261216120000_f08_reply_credits.sql`.
- Mevcut DB upgrade: `supabase migration up` yerel yığına uygulandı. Tüm pgTAP
  1695/1696. Tek kırmızı, bilinen `privacy_data_rights_test.sql` #10
  (`knowledge_corrections` envanteri). F08 ile ilgisiz.
- Sıfır DB: ayrı geçici yığında (`caelaisalesagent-f08-zero`) tüm migration'lar
  ve seed sıfırdan kuruldu. pgTAP 1695/1696, aynı bilinen #10. Yığın sonra
  durduruldu.
- `supabase/tests/database/reply_credits_test.sql` 40/40:
  - RLS, anon ve tarayıcı rolleri için ret, katalog yalnız okunur.
  - Haiku 1 kredi, Sonnet 10 kredi. Mevcut planlar sınırsız. Yeni plan kredi
    satırını kendiliğinden alıyor.
  - 12 kredilik planda: Sonnet 10 düşüyor, aynı yanıt ikinci kez düşülmüyor,
    farklı oranla yeniden düşme isteği reddediliyor, sığmayan Sonnet çağrıdan
    önce reddediliyor, iki Haiku 11 ve 12'ye çıkarıyor (son kredi geçiyor),
    sonraki reddediliyor. Kullanım 12'de kalıyor. Yumuşak ve sert uyarılar
    yazılıyor.
  - Bilinmeyen model çağrıdan önce de, düşme sırasında da reddediliyor.
  - 15 kredilik planda 20 yanıt: 15 tüketildi, 5 reddedildi.
  - Tenant izolasyonu: tenant A'nın yanıtı yalnız A'dan düşüyor. F ve G
    kullanımları değişmiyor. Tarayıcı kullanıcısı RPC'yi çalıştıramıyor.
  - Bekleyen plan kredi harcayamıyor. +1.000 ek paket limiti dönem içinde
    1012'ye çıkarıyor. Geçmiş oran, geçerli olduğu zamana göre okunuyor.
  - Personel dışı kullanıcı çarpanı değiştiremiyor.
- `supabase/tests/database/billing_usage_test.sql`: zorunlu metrik sayısı 8'den
  9'a çıktı (`credits`). Beklenti gevşetilmedi, yeni metrik eklendi.
- Gerçek eşzamanlılık: `bash docs/evidence/F08/credit-race.sh`, 20 ayrı psql
  oturumu aynı anda 15 kredilik planda 20 yanıt düştü:

  ```
       15 consumed
        5 rejected
  Sonnet retry: duplicate; ledger rows/credits: 16/25
  ```

- Aynı yanıtın eşzamanlı tekrarı: betik son 10 krediyi kullanan bir Sonnet
  yanıtını ilk oturumda açık tutarken aynı yanıtı ikinci oturumda yeniden
  düşürüyor. Düzeltmeden önce ikinci işlem `rejected` dönüyordu. Kredi iki kez
  düşmüyordu ama ajan yanıtı atıp konuşmayı yanlışlıkla insana devredebiliyordu.
  `20261216163500_f08_reply_credit_retry.sql` aynı yanıtın işlemlerini mesaj
  satırı kilidiyle sıraya alıyor. Şimdi ikinci işlem `duplicate` dönüyor,
  defterde tek 10 kredilik satır var. Farklı yanıtlar yine kuruluş kilidiyle
  korunuyor.

- `supabase db advisors` güvenlik ve performans: sorun yok.

## Uygulama

- `npm run lint`, `npm run typecheck` temiz. `npm test` 1144/1144.
  - `tests/unit/reply-credits.test.ts` 10 test: Haiku 1, Sonnet 10, kredi
    bitince model hiç çağrılmıyor, son kredi geçiyor ve sonraki reddediliyor,
    bilinmeyen model ve okunamayan defter fail-closed, yarışta reddedilen
    düşmede yanıt atılıyor ve yan etki çalışmıyor, başarısız model turu kredi
    düşmüyor, aynı yanıt bir kez düşülüyor.
  - `tests/component/billing-credits.test.tsx` 3 test: kalan kredi satırı,
    negatif kalan yok, sınırsız ve bekleyen planda kalan gösterilmiyor.
- Playwright harness (`--project=harness`), standart ve harness derlemeleri
  geçti:
  - `tests/e2e/harness/reply-credits.spec.ts`: demo adaptörle widget yanıtı 1
    kredi düştü. Kredi bitince ikinci soru model çağrılmadan devir metniyle
    yanıtlandı. Konuşma insana geçti. Defterde tek kredi kaydı var. Abonelik
    ekranında "Kredi (bu dönem)" ve "Kalan 1.500 kredi" 375 ve 1440 px'te
    görünüyor. Yatay taşma yok, axe temiz.
  - Aynı koşuda `widget-conversation.spec.ts` ve `billing.spec.ts`: 15/15.
- Ekran görüntüleri: `billing-credits-375.png`, `billing-credits-1440.png`.

- Ek koşu: `shadow-review`, `agent-settings`, `inbox` 2/6. Dört kırmızı kredi
  yoluna ulaşmadan duruyor: paylaşılan veritabanında ajan silme FK hatası
  (`agent_publication_events`), fixture'da yayın sürümü, gelen kutusu başlığı
  ("Konuşma gelen kutusu" bulunamadı) ve axe ihlalleri. Bunlar başka oturumların
  arayüz ve veri değişiklikleriyle ilgili, F08 dışı.

## Açık

- Plan limitlerine paket kredilerinin atanması, yönetim panelinde kredi limiti
  ve müşteri özetinde kredi satırı F06'nın işidir.
- Deneme paketindeki "300 toplam" kredi şimdilik dönem içi akış olarak
  tanımlandı.
