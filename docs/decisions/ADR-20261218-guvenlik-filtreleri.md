# ADR-20261218: Site güvenlik filtreleri (IP, ülke, spam, konu dışı)

## Bağlam

ChatLab paritesi site başına güvenlik filtreleri istiyor: IP ve ülke engeli,
spam ve konu dışı mesaj filtresi. Filtre panelde ayarlanır ve widget'ta sunucuda
uygulanır. Ürün kuralı: riskli kararlar deterministik, insana devretme yolu
açık, loglarda PII yok.

## Karar

- Ayarlar `public.site_security_filters` tablosunda, site başına tek satır:
  `blocked_ips inet[]` (tek IP veya CIDR, en çok 200), `blocked_countries` (ISO
  3166-1 alpha-2, büyük harf), `spam_filter_enabled`, `spam_max_links`,
  `spam_max_chars`, `blocked_topics` (en çok 50 ifade, 2–60 karakter). Satır
  yoksa hiçbir filtre yoktur. Biçim DB kısıtıyla da doğrulanır.
- RLS: kuruluş üyeleri okur; owner/admin/editor (sitenin kendi yazma rolleri)
  ekler ve günceller; başka tenant okuyamaz, yazamaz. anon hiçbir şey görmez.
  Sunucu service role ile okur.
- Zorlama uygulama sunucusunda saf fonksiyonlarla yapılır
  (`lib/widget/security-filters.ts`). Model kullanılmaz.
  - IP/ülke: bootstrap'ta ve oturum token'ı taşıyan her istekte
    (`requireWidgetSession`). Engelli ziyaretçi bootstrap'ta F07 ile aynı tek
    tip `403 WIDGET_DENIED` alır; oturum isteklerinde de aynı 403 döner. Sebep
    dışarı sızmaz.
  - Spam: link sayısı, uzunluk, aynı karakterin uzun tekrarı. Aynı mesajın 30 sn
    içinde tekrarı zaten DB kuralıdır (`widget_post_message`). Spam mesaj
    kaydedilmez, modele gitmez, kredi ve mesaj kotası harcanmaz;
    `422 WIDGET_MESSAGE_BLOCKED`.
  - Konu dışı: site sahibinin listesi; Türkçe küçük harf + aksan katlama
    (İ/ı/I/i, ş/s…) ve kelime başı eşleşmesi (ek alabilir). Eşleşen mesaj
    kaydedilmez, modele gitmez, kredi harcanmaz; ziyaretçiye sabit nazik yanıt
    `handoff: true` ile döner, insana devretme bağlantısı görünür kalır.
- Ülke kaynağı: `WIDGET_CLIENT_COUNTRY_HEADER` ortam değişkeninin adlandırdığı
  başlık. Vercel'de `x-vercel-ip-country` (platform yazar, istemci
  değiştiremez). Değişken boşsa veya başlık gelmezse ülke filtresi uygulanmaz;
  yerel geliştirmede durum budur. IP, mevcut `WIDGET_CLIENT_IP_HEADER`
  başlığının son girdisinden okunur; okunamazsa IP filtresi uygulanmaz.
- Sayaç: F07 `widget_denial_counts` tablosuna `ip_blocked`, `country_blocked`,
  `spam`, `off_topic` sebepleri eklendi; yazma yalnız service role'e açık
  `public.record_widget_filter_hit` ile. IP, ülke, mesaj metni saklanmaz.
  Anahtar sağlığı uyarısı yalnız anahtar sebeplerini okur.

## Alternatifler

- Filtreyi SQL'de (`inet <<=`) zorlamak: IP ve ülke başlıkları uygulamada; her
  RPC'nin imzasını değiştirmek gerekirdi.
- Konu dışı için model sınıflandırması: kullanıcı kararıyla reddedildi
  (deterministik olmalı, kredi harcamamalı).
- Konu dışı mesajı kaydetmek: yeni RPC ve kota istisnası gerektirirdi; ilk sürüm
  kaydetmez.

## Geri alma

Yeni migration ile tablo, fonksiyon ve yeni sebepler kaldırılır; uygulama satır
bulamayınca filtresiz çalışır.
