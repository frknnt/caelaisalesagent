# ADR-20261205: Entitlement kontrolü ve usage ledger

## Bağlam

P3.3, her maliyetli aksiyonun entitlement kontrolünden geçmesini ve fatura
olmasa da kullanımın doğru ölçülmesini istiyor. Uygulama katmanındaki kontroller
atlanabilir ve yarışa açıktır.

## Karar

- Ölçüm ve zorlama veritabanında yapılır: insert trigger'ları
  `private.consume_entitlement` çağırır. Tenant abonelik satırı `FOR UPDATE` ile
  kilitlenir, böylece quota race sıralanır.
- Red, exception değil sonuç olarak döner. Trigger insert'i reddeder; uyarı
  commit edilen yolda (limite ulaşma veya `check_entitlement`) kalıcı yazılır.
- Stok metrikleri birikimlidir ve silmede negatif kayıtla düşer. Akış metrikleri
  dönem bazlıdır. Ledger append-only'dir.
- Gerçekleşmiş LLM maliyeti asla reddedilmez, yalnız ölçülür. Yeni harcamayı
  çağrı öncesi plan kontrolü engeller.
- Widget kotada insana devreder. İnsan tarafından yürütülen konuşmanın mesajları
  ölçülür ama engellenmez.

## Alternatifler

Yalnız uygulama katmanında kontrol (yarışa açık), dblink ile otonom uyarı yazımı
(gizli bağlantı ve karmaşıklık), aylık sıfırlanan stok sayacı (yanlış ölçüm).

## Sonuçlar ve riskler

Tenant başına tek kilit, yoğun tenant'ta mesaj insert'lerini sıralar. Override
yalnız alan bazında plan değerini değiştirir; null değer "plan değeri" anlamına
gelir. Organization silme, ledger FK'si nedeniyle restrict'tir; bu P3.4'ün veri
hakları işiyle çözülür.

## Geri alma

Yeni append-only migration ile trigger'lar düşürülür ve widget eski
`widget_post_message`'a döner. Ledger kayıtları silinmez.
