# ADR: Ajans, müşteri tenant'ı ve site hiyerarşisi

## Bağlam

P3.1 bir ajansın birden çok müşteriyi yönetmesini isterken mevcut bütün ürün
verisi `organization_id` ile tenant olarak ayrılıyor. Bu anahtarı değiştirmek
önceki migration'ları ve RLS sözleşmesini kırardı. Müşteri
salt-okunur/onaylayıcı rolleri ile ajans rolleri de aynı yetki alanı değildir.

## Karar

- `organizations` müşteri tenant'ı olarak kalır;
  `agencies -> agency_clients -> organizations -> sites` ek hiyerarşidir.
- Ajans rolleri `owner/admin/operator/viewer`, müşteri workspace rolleri
  `approver/read_only` olarak ayrı tablolarda tutulur.
- Mevcut tenant helper'ları ajans erişimini yalnız atanmış client edge'i
  üzerinden tanır. Müşteri rolleri yalnız kendi `organization_id` değerini
  görür.
- Upgrade backfill'i yalnız mevcut owner/admin/editor kullanıcılarını ajans
  ekibine taşır. Sales/viewer kullanıcıları ajans üyesi yapılmaz.
- Template clone, kaynak sürüm ve snapshot'ı sabitler. Kaynak template'in
  sonraki sürümü clone'u değiştirmez.
- Brand kit agency -> client -> site sırasında birleşir. Private Storage yolu
  organization/site prefix'i taşır ve RLS aynı kapsamı doğrular.
- Connector config müşteri `organization_id` alanını korur. Plaintext secret
  yalnız mevcut güvenlik-definer RPC girdisi olur; Vault çözümü service-role
  worker'a özeldir.

## Alternatifler

- Organization'ı ajans yapmak ve bütün mevcut tablolara `client_id` eklemek
  reddedildi: geniş, riskli ve upgrade maliyeti yüksektir.
- Ajans kullanıcılarını her client'ın `memberships` tablosuna kopyalamak
  reddedildi: üyelik drift'i ve yanlış revoke riski doğurur.
- Template clone'larını kaynağa canlı bağlamak reddedildi: müşteri yayını
  onaysız değişebilirdi.

## Sonuçlar ve riskler

Ajans kullanıcıları tek üyelikle atanmış client'ları yönetir; müşteri
kullanıcısı yalnız kendi tenant'ını görür. RLS helper değişikliği bütün eski
tabloları etkilediğinden tam pgTAP paketi zorunludur. Bir client'ın başka ajansa
taşınması bu taskta yoktur ve ayrı, audit'li işlem gerektirir.

## Geri alma

Hosted ortamda uygulanmış migration değiştirilmez. Yeni append-only migration
ile P3.1 RPC grant'leri kapatılır, ajans edge'leri paused yapılır ve Storage
yazma policy'leri geri çekilir. Mevcut organization/site ve immutable clone
kayıtları silinmez.
