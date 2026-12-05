# P3.3 kanıtı

## Kapsam

Plan, abonelik, entitlement, override ve append-only `usage_ledger`; agent,
site, seat, connector ve storage stok metrikleri (birikimli, silmede negatif
kayıtla düşer), message, ingestion ve `llm_cost_micros` akış metrikleri (dönem
bazlı). Manual invoice modu varsayılandır; provider webhook'u idempotent ve sıra
korumalıdır. Soft/hard limit, grace, admin override ve kalıcı usage alert
vardır.

## Devralınan yarım işte düzeltilenler

1. Hard limit reddi artık exception değil, `rejected` sonucu olarak dönüyor.
   Uyarı commit edilen işlemde yazılıyor: limite ulaşılınca, `check_entitlement`
   reddinde ve widget wrapper'ında.
2. Stok metrikleri aylık sıfırlanmıyor; silme trigger'ları negatif kayıt
   yazıyor. Upgrade yolunda mevcut satırlar opening balance olarak ledger'a
   alınıyor.
3. Widget `widget_post_message_metered` üzerinden gidiyor. Kota dolunca ya da
   abonelik pasifse konuşma insana devrediliyor (`quota_exceeded` gerekçesi,
   audit ve e-posta kuyruğu), ziyaretçi mesajı insan için saklanıyor ve model
   çağrılmıyor. Ziyaretçi güvenli bir SSE yanıtı alıyor.
4. Dashboard uyarı metni tek metin düğümüne alındı, bileşen testi beklenti
   gevşetilmeden geçiyor.

Ek olarak gerçekleşmiş LLM maliyeti limit aşılsa da her zaman kaydediliyor.
Model çağrısından önce plan tavanı `check_entitlement` ile denetleniyor
(`planRemainingMicros`). `billing_cost_reconciliation` tenant bazlı mutabakat
sağlıyor.

## Sonuçlar

- `CAEL_NEXT_DIST_DIR=.next-check npm run check`: format, lint, typecheck, 48
  dosya / 632 Vitest ve build PASS.
- Sıfır DB (geçici 6552x stack'i): 36 migration ve seed PASS. Tüm pgTAP 28 dosya
  / 822 assertion PASS (P3.3: 75/75).
- P3.3 E2E ve smoke: 7/7 PASS (375 ve 1440 px dashboard, axe, klavye, yatay
  taşma yok, eşzamanlı iki site insert'inde yalnız biri geçiyor).

## Kart testleri

- Webhook: duplicate no-op ve tek kayıt, out-of-order durumu geri almıyor ve
  audit'leniyor, aynı event id ile değişen payload `40001` dönüyor.
- Plan düşürme: mevcut kullanım korunuyor, sonraki aşım engelleniyor, silme
  kapasite açıyor, override tavanı yükseltiyor.
- Quota race: abonelik satır kilidiyle sıralanıyor; E2E'de paralel insert'ten
  yalnız biri geçiyor.
- Cost reconciliation: tenant bazlı delta 0, başka tenant sonuçta görünmüyor,
  tüm tenant'larda delta 0.
- RLS: anon deny, authenticated salt okunur ve tenant izole, viewer
  override'ları göremiyor, tarayıcı RPC'leri ve usage sahteciliği deny.

## Denenemeyenler

Gerçek ödeme sağlayıcısı (checkout/portal), hosted Supabase, production deploy,
Safari/Firefox. Checkout/portal yerine manual invoice modu ve imza doğrulaması
çağıran tarafa ait provider-nötr `apply_billing_event` teslim edildi. Ücretli
API kullanılmadı.
