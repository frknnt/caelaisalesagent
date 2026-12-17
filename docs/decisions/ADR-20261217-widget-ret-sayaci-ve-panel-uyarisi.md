# ADR: Widget ret sayacı ve panel uyarısı (Denetim F07)

Durum: **Kabul edildi** (denetim bulgusu F07, 2026-12-17).

## Bağlam

İptal edilmiş anahtar veya izinsiz alan adıyla yüklenen widget
`403 WIDGET_DENIED` alıyor ve loader sessizce kendini kaldırıyordu. Ret yalnız
sunucu logunda nedeni olmadan duruyordu. Panel iptal edilmiş anahtarları süzdüğü
için işletme sahibi hiçbir uyarı görmüyordu. Müşteri sitesindeki kod panelden
okunamaz; hangi anahtarın kullanıldığı ancak ziyaretçi isteklerinden anlaşılır.

## Karar

- `public.widget_denial_counts`: site, neden ve saat başına tek satır, sayı ve
  son ret zamanı. Alan adı, anahtar, IP, origin veya ziyaretçi verisi yok. Yedi
  günden eski satırlar aynı sitenin bir sonraki reddinde silinir.
- `public.widget_bootstrap` aynı imza ve aynı genel `denied` çıktısıyla yeniden
  tanımlandı. Ret olduğunda `private.record_widget_denial` tanınan anahtarın
  nedenini (`revoked_key`, `expired_key`, `site_inactive`, `domain_not_allowed`)
  sayar. Bilinmeyen anahtar hiçbir siteye yazılmaz, böylece rastgele istekler
  bir kiracının paneline gürültü ekleyemez.
- Yazma yalnız bu fonksiyondadır. Üyeler kendi kuruluşlarının satırlarını RLS
  ile okur; service role okuyup silebilir (destek sıfırlaması), yazamaz.
- Panel (owner/admin) kırmızı uyarıyı şu durumlarda gösterir: kayıtlı canlı
  anahtar iptal veya süresi dolmuş; en yeni canlı anahtardan sonra iptal/süre
  reddi gelmiş; etkin anahtar için hazır alan adı yok; etkin anahtar yok. Yalnız
  izinsiz alan adı reddi sarı bilgi notudur, çünkü anahtarın başka bir sitede
  denenmesi kendi sitedeki kurulumu bozmaz.
- Yenileme mevcut `create_site_key` ile yeni canlı anahtar üretir; eski
  anahtarları iptal etmez, çalışan bir gömülü kodu kırmamak için.

## Reddedilenler

- Ret yanıtında nedeni dönmek: anahtarın varlığını ve durumunu dışarı sızdırır.
- Her reddi ayrı satır olarak tutmak: 403 akışında sınırsız büyür.
- Loader'a konsol uyarısı: loader gzip bütçesi (6 KB) sınırdaydı; tarayıcı
  başarısız isteği zaten bir kez gösteriyor ve gözlem artık panelde.

## Geri alma

Yeni bir migration ile `widget_bootstrap` 20261124124228 tanımına döndürülür,
`private.record_widget_denial` ve tablo kaldırılır. Panel bileşeni sorgu
hatasında sessizce gizlenir, bu yüzden geri alma sırasında sayfa kırılmaz.
