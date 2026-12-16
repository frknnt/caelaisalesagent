# F06 · İç plan limitleri

16 Aralık 2026 · Yerel geliştirme ve izole test ortamları

## Geçiş

Yerel geliştirme veritabanında 8 aktif ve 6 bekleyen kuruluş `manual_default`
planındaydı. Dokuz üst sınır da boştu.
`20261216170500_f06_manual_default_limits.sql` yalnızca bu plandaki boş sert
limitleri doldurur. Önceden belirlenmiş uyarı eşiği daha yüksekse altına inmez.
Kısıt, sert limitin tekrar boşaltılmasını engeller.

İkinci migration `20261216171000_f06_universal_limits.sql` ilk pilot değerlerini
[ChatLab Universal Start](https://www.chatlab.com/pricing/) ile eşleştirir.
Yerel iç plan için Start varsayıldı. Aylık yanıt kredisi, asistan ve kullanıcı
sayısı eşleştirildi. Ziyaretçi mesajı kredi düşmez. Diğer altı limit Cael'in
teknik sınırlarıdır. Asistan başına 11 milyon eğitim karakteri, toplam dosya
boyutundan ölçülemez. Karakter kotası uygulanmadı.

Kullanım iki kişiyi veya iki asistanı aşıyorsa, özel hakkı olmayan kuruluşun
mevcut stok miktarı dönemlik ek paketler düşüldükten sonra `F06_LEGACY_STOCK`
ile korunur. İç plandan çıkıldığında bu kayıt kapanır. Yerelde kullanıcı ve
asistan için birer koruma kaydı oluştu. 14 kuruluşta mevcut kullanımın geçerli
limiti aştığı metrik kalmadı. Yeni test veritabanında altı üyeli örnek kuruluş
için ayrıca bir davet koltuğu ayrıldı.

| Metrik                  |   Yerel pilot limiti | Geçişte en yüksek kullanım |
| ----------------------- | -------------------: | -------------------------: |
| Asistan                 |                    2 |                          3 |
| Site                    |                    5 |                          5 |
| Kullanıcı               |                    2 |                          6 |
| Bağlantı                |                   10 |                          7 |
| Depolama                |              100 MiB |                   327 bayt |
| Dönemlik mesaj          |                3.000 |                         91 |
| Dönemlik bilgi işleme   |                  100 |                         40 |
| Dönemlik yanıt kredisi  |                2.400 |                          8 |
| Dönemlik model maliyeti | 25.000.000 mikro USD |                          0 |

Bunlar yerel pilot varsayımlarıdır. Üretim geçişinden önce kuruluş bazında
kullanım, sözleşme ve ek hakları kontrol edin. Daha yüksek sözleşme hakkını
yönetim panelinde gerekçeli özel limit olarak tanımlayın. Stok silinmez. Sınırda
yeni tüketim durur. Özel limitler, toleranslar ve etkin ek paketler mevcut
hesaplama sırasıyla uygulanır. Maliyet kontrolü çağrı öncesinde defterdeki
bakiyeyi okur. Eşzamanlı dış çağrılar için bakiye ayırmaz.

Mevcut kuruluşlar taşınmadı. Bekleyen abonelikler etkinleştirilmedi. Ticari
paketler yerelde tanımlı değildi. Fiyat, yayın ve deneme süresi değişmedi.
F08'de anılan dönemler arası toplam deneme kredisi ve ücretli paket atamaları
ayrıca ele alınmalı.

## Doğrulama

- Temiz veritabanında tüm migration zinciri geçti. pgTAP 1718/1719. Tek hata
  `privacy_data_rights_test.sql` 10. kontroldeki `knowledge_corrections`
  envanter kaydı.
- Mevcut yerel veritabanında yalnız F06 uygulandı. İlk geçişte abonelik
  satırlarının özet değeri ve defter, özel hak ve ek paket satır sayıları aynı
  kaldı. İkinci geçiş sadece iki stok koruması ekledi. `default_limits_test.sql`
  ve `reply_credits_test.sql` 57/57 geçti.
- Son kredinin kullanımı, yetersiz bakiyede pahalı modelin reddi, son mesajdan
  sonra insana devir, yetkisiz değişiklik reddi ve yönetici kredi güncellemesi
  doğrulandı.
- Lint, typecheck, iki derleme ve Vitest 1148/1148 geçti. Son SQL ve test
  düzenlemesinden sonra ilgili 48 test yeniden geçti. Genel `npm run check` F06
  dışındaki 32 biçim uyarısında durdu.

- Playwright 15/15 geçti. Yönetici formu, kota yarışı, son kredi sonrası devir
  ve abonelik görünümü doğrulandı. [Mobil](billing-375.png) ve
  [masaüstü](billing-1440.png) örnekleri yedi koltuklu test kuruluşuna ait.

## Geri alma

Önce yeni migration ile `end_default_stock_protection` tetikleyicisini ve ilgili
private fonksiyonu kaldırın. Önceki stok sınırları mevcut kullanımı karşılıyorsa
sadece F06 koruma kayıtlarını kapatın.

Pilot değerleri hatalıysa yönetim panelinden gerekçeyle yeni sonlu limitler
tanımlayın. Tam geri alma için yeni migration ile
`manual_default_requires_limit` kısıtını kaldırın ve sadece geçişte değişen
limitleri önceki değerlerine döndürün. Abonelik, kullanım ve ek paket geçmişini
silmeyin.

## Commit doğrulaması

16 Aralık 2026. Migration'lar `20261216170500` ve `20261216171000` adına
taşındı.

- Davet kabul testi (`audit_events_test.sql` 25-26) yükseltilmiş yerel DB'de
  kırılıyordu. Kök neden: geçiş A kiracısının koltuk sınırını o anki 6 üyeye
  sabitliyor, sıfır DB'de seed 7 veriyor. Test boş koltuğa dayanıyordu. Test
  verisi A için bir koltuk ayırıyor. `default_limits_test.sql` iki koltuk
  sınırında üçüncü üyenin reddini ve ek koltukla kabulünü de doğruluyor (19/19).
- HEAD'de stok sayaçları kayıt eklenmeden önce çalışıyordu. Her taslak kaydı bir
  asistan daha sayıyordu ve 2 asistan sınırıyla taslak kaydı duruyordu
  (`agent_settings_test.sql` #14).
  `20261216165000_stock_metering_after_insert.sql` F06 ile birlikte gelir. Seed,
  A ve B örnek kuruluşlarını etkin plana alır.
- Temiz HEAD kopyasında yükseltme yolu pgTAP 1644/1644, sıfır DB 1653/1653.
  Yerel geliştirme DB'si 1720/1721; tek hata bilinen
  `privacy_data_rights_test.sql` #10.
- Playwright 11/13: iç plan formunda dokuz zorunlu sert limit, kredi ek paketi,
  kota yarışı ve son krediden sonra devir geçti. İki hata HEAD'in eski abonelik
  testi. Abonelik ekranındaki kalan kredi satırı ve [mobil](billing-375.png),
  [masaüstü](billing-1440.png) görüntüleri commit edilmemiş abonelik ekranı
  işine aittir.
