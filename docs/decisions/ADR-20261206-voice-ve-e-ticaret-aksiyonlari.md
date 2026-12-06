# ADR-20261206: Voice ve e-ticaret aksiyonlari

Status: Accepted (P6.2)

## Context

P6.2 telefon/voice oturumu ve e-ticaret aksiyonlari (katalog, oneri, fiyat/stok,
sepet, odeme yonlendirmesi, siparis durumu) ister. Kart kurallari: model fiyat,
stok veya odeme sonucu uydurmaz; yuksek riskli aksiyon dogrulanmis tool ve
kullanici onayiyla calisir; kayit/transcript icin consent zorunludur; AI ilk
etkilesimde kendini aciklar; insana devretme yolu vardir. Gercek telefon, odeme,
magaza veya ucretli LLM hesabi bu task'ta kullanilamaz.

## Decision

- **Saglayicidan bagimsiz adaptorler.** `lib/commerce/types.ts`
  (`CommerceProvider`: search, getProducts, createCheckoutSession, verifyEvent,
  paymentOrigins) ve `lib/voice/types.ts` (`VoiceProvider`: speak + cancel,
  transfer; `VoiceClock`). Tool'lar, route'lar ve veritabani saglayici degisince
  ayni kalir. Bugun yalniz deterministik harness saglayicisi vardir
  (`lib/commerce/adapters/harness.ts`); registry onu yalniz harness build'inde
  (`CAEL_HARNESS_BUILD`, build-time) **ve** loopback harness gate'inde verir.
  Standart build'de commerce tamamen kapalidir (route'lar 404).
- **Server truth.** Fiyat ve stok yalniz saglayicidan gelir. `quoteCart` teklifi
  saglayici verisiyle kurar; tutar veritabaninda
  (`private.commerce_lines_total`) yeniden hesaplanir. Model tool argumani
  olarak fiyat veremez (schema'da alan yok). Bitmis widget turunda
  `guardCommerceTurn`, cevaptaki her tutari ve stok iddiasini yalniz commerce
  tool ciktilariyla karsilastirir; kanitsiz tutar/stok varsa cevap guvenli
  metinle degistirilir (knowledge snippet'i kanit sayilmaz).
- **Iki adimli odeme, yalniz yonlendirme.** `prepare_checkout` tool'u yan
  etkisizdir: yalniz teklif (`awaiting_confirmation`, quote hash, 15 dk) yazar.
  Saglayici checkout oturumu yalniz ziyaretci widget'ta acikca onaylayinca
  (`POST /api/widget/v1/commerce/checkout`, `confirm: true`, ayni session, ayni
  quote hash) yeniden fiyatlanarak olusturulur; fiyat/stok degismisse yeniden
  onay istenir. Redirect URL https ve saglayicinin izinli origin'inde olmalidir.
  Kart verisi sistemden gecmez; tabloda kart alani yoktur.
- **Odeme sonucu yalniz imzali olaydan.** `paid` durumuna tek yol
  `commerce_apply_payment_event`: imzali + taze (300 sn) saglayici olayi,
  `(provider, event_id)` idempotency, tutar ve para birimi eslesmesi (uyusmazsa
  `review`), yalniz `redirected` checkout. Replay ayni sonucu dondurur, ikinci
  siparis olusmaz.
- **Dogrulanmis kimlik.** Siparis durumu yalniz ayni widget session'inda, ayni
  tenant/site icin, son 30 dakikada tek kullanimlik kodla dogrulanmis iletisim
  hash'i (tenant kapsamli SHA-256) siparisin iletisim hash'iyle eslesirse doner;
  aksi halde "bulunamadi" ile ayni cevap (enumeration yok). Kod baslatma 15
  dakikada 3, dogrulama 5 deneme ile sinirli. Challenge tablosu hicbir role
  select edilemez.
- **Voice oturumu.** Sira sabittir: AI aciklamasi (insana gecis secenegi ve
  consent sorusu dahil) -> consent (bir tekrar; belirsizse `declined`) ->
  konusma. Oturum satiri aciklama duyulur duyulmaz acilir
  (`ai_disclosure_version` zorunlu). Transcript yalniz consent `granted` ise
  yazilir (DB de reddeder). Barge-in sesi aninda keser, yalniz duyulan kismi
  `interrupted` olarak saklar; kesilen tura gec gelen cevap atilir. 700 ms'de
  dolgu cumlesi, 6 sn responder zaman asimi -> insana devir. Devirden sonra
  agent susar (DB `voice_agent_silenced`).
- Tum yazma yollari `service_role` SECURITY DEFINER RPC'leridir; uyeler yalniz
  kendi tenant'larini okur.

## Consequences

- Gercek bir odeme/magaza/telefon saglayicisi eklemek yeni bir adaptor ve
  registry kaydi demektir; adaptorun imza dogrulamasi ve izinli odeme
  origin'leri zorunlu sozlesme parcasidir.
- Widget'ta onay dugmesi UI'si bu task'ta baglanmadi; API sozlesmesi ve testleri
  hazir. Voice icin HTTP/telefon girisi yok; denetleyici ve RPC'ler hazir.
- Geri alma: registry'den saglayici kaldirilinca commerce kapanir; yeni
  append-only migration ile RPC grant'leri geri cekilir; ledger silinmez.
