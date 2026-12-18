# ADR-20261218: Paket bayrakları (canlı sohbet, hafıza, içgörü)

## Bağlam

ChatLab paritesi canlı sohbet, hafıza ve içgörü özelliklerinin plana
bağlanmasını istiyor. `plan_entitlements` sayısal limit tutar (soft/hard/grace,
ledger); açık/kapalı bir özellik için bu modeli genişletmek üç tablonun metric
kısıtını ve ledger'ı etkilerdi.

## Karar

- Bayraklar `billing_plans` üzerinde üç boolean sütundur: `feature_live_chat`,
  `feature_memory`, `feature_insights`. Varsayılan ve mevcut tüm planlar `true`;
  bugünkü müşteriler değişiklik görmez. Kapatmak Cael personelinin
  `platform_set_plan_features` RPC'siyle (denetim kaydıyla) yapılır.
- Kaynak tek: `private.plan_features(org)`. Üyeler ve sunucu
  `public.plan_features` ile okur; başka tenant reddedilir. Okunamayan değer
  kapalı sayılır.
- Zorlama deterministiktir: site trigger'ı kilitli özelliği açmayı reddeder,
  yeni sitede kapalı başlatır. Server action'lar ve CSV route'u reddeder,
  sayfalar kilitli görünümü (owner/admin için "Planı yükselt") gösterir. Widget
  çalışma anında site ayarı ile bayrağın VE'sini kullanır.
- Plan düşünce site ayarları silinmez; yükseltmede geri gelir.
- Canlı sohbet bayrağı yalnız gerçek zamanlı widget sohbetini kapatır. İnsana
  devretme yolu (handoff URL, kredi bitince devir, gelen kutusunda devralma)
  ürün kuralı gereği açık kalır.

## Alternatifler

`plan_entitlements`'a boolean metric (limit semantiği karışır, ledger
etkilenir); ayrı `plan_features` tablosu (üç sabit bayrak için gereksiz join ve
RLS).

## Geri alma

Yeni migration ile trigger düşürülür ve sütunlar `true`'ya çekilir; uygulama
`plan_features` her zaman açık döndüğünde eski davranışa döner.
