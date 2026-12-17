# F07 · Widget sessizce başarısız

17 Aralık 2026 · Yerel geliştirme ve ayrı test yığını (`caelaisalesagent-f07`)

## Yeniden üretme ve kök neden

Örnek kuruluş A'nın pazarlama sitesi 8 Aralık'ta iptal edilmiş anahtarı
kullanıyordu. `widget_bootstrap` iptal anahtar, süresi dolmuş anahtar, izinsiz
alan adı ve kapalı site için aynı `denied` sonucunu veriyor; uç
`403 WIDGET_DENIED` döndürüyor, loader sessizce kendini kaldırıyordu. Ret nedeni
hiçbir yere site bazında yazılmıyordu ve yayın sayfası iptal anahtarları süzdüğü
için sahibi uyarı görmüyordu.

| Deneme (yerel DB, service role) | Sonuç   |
| ------------------------------- | ------- |
| İptal anahtar, `cael.localhost` | denied  |
| Geçerli anahtar, aynı host      | allowed |
| Geçerli anahtar, yabancı host   | denied  |

## Değişiklik

- `widget_denial_counts`: site, neden, saat, sayı ve son ret zamanı. Alan adı,
  anahtar, IP veya ziyaretçi verisi yok. Bilinmeyen anahtar yazılmaz. Ziyaretçi
  yine tek tip `denied` alır.
- Genel bakış ve Test ve yayın: owner ve admin için kırmızı uyarı ve "son 24
  saatte N red" özeti. Yayın sayfasında **Yeni canlı anahtar oluştur** düğmesi
  (mevcut `create_site_key`). Editor ve altı uyarıyı ve düğmeyi görmez.
- Hiç anahtarı olmamış site kurulumdadır, uyarı almaz.

## Tarayıcı kanıtı (Playwright Chromium)

`tests/e2e/widget/key-health.spec.ts` 375 ve 1440 px'te: iptal anahtarlı
ziyaretçi sayfasında widget yok ve betik hatası yok; genel bakışta kırmızı uyarı
ve "iptal edilmiş anahtar: 1"; Test ve yayın'da yeni anahtar oluşturulunca uyarı
kalkıyor ve yeni anahtarla widget açılıyor. Yabancı hostta ret sarı not olarak
sayılıyor, editor uyarıyı ve düğmeyi görmüyor. Ekran görüntüleri sonraki
koşularda üzerine yazıldığı için saklanmadı.

## Otomatik kontroller

Sonuçlar ilerleme notundaki F07 kaydındadır.

## Yerel geliştirme

`.env.local` içindeki `CAEL_WIDGET_SITE_KEY` iptal edilirse panelde uyarı
görünür. Yenileme adımları
[runbook'ta](../../runbooks/WIDGET_KURULUM_VE_ANAHTAR.md). Gizli değerler repoya
veya sohbete yazılmaz.

## Sınırlar ve geri alma

Harici sitenin hangi kodu kullandığı yalnız ziyaretçi istekleriyle görünür; hiç
ziyaret yoksa sayım da olmaz. Geri alma için yeni bir migration ile
`widget_bootstrap` önceki tanımına döner, tablo ve kayıt fonksiyonu kaldırılır.
