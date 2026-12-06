# P6.2 kanit - Voice/phone ve e-ticaret aksiyonlari

Tarih: 2026-12-06. Yerel Supabase stack (CLI 3.4.0), mevcut DB'ye
`npx supabase migration up` (upgrade yolu). Gercek telefon/voice, odeme,
e-ticaret veya ucretli LLM cagrisi yapilmadi: tum saglayicilar deterministik
fake/harness saglayicisidir (sanal saat, imzali sahte webhook, FakeLlm).

## Komutlar ve sonuclar

| Komut                                                                                                                                                     | Sonuc                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `npx supabase migration up`                                                                                                                               | PASS (P6.2 migration mevcut DB'de)                           |
| `npx supabase test db supabase/tests/database/voice_commerce_test.sql`                                                                                    | 58/58 PASS                                                   |
| `npx supabase test db .../privacy_data_rights_test.sql .../crm_revenue_sync_test.sql .../experiment_engine_test.sql`                                      | 116 + 35 + 60 PASS (envanter guard'i dahil)                  |
| `npm run db:types:check`                                                                                                                                  | Tipler eslesiyor                                             |
| `npx vitest run tests/unit/commerce.test.ts tests/unit/voice-session.test.ts tests/unit/harness-gate.test.ts`                                             | 37/37 PASS (commerce 15, voice 10, harness gate)             |
| `CAEL_NEXT_DIST_DIR=.next-check npm run check`                                                                                                            | PASS (format, lint, typecheck, 60 dosya / 805 Vitest, build) |
| `npm run test:e2e -- tests/e2e/harness/commerce-payment.spec.ts tests/e2e/standard/commerce-closed.spec.ts tests/e2e/harness/widget-conversation.spec.ts` | 11/11 PASS (sign-in + P6.2 2 + widget regresyonu 8)          |

## Kartin zorunlu testleri

- Voice latency/interruption (unit, sanal saat): 20 turda p95 ilk ses 1200 ms
  butcesinde; yavas cevapta 700 ms'de dolgu cumlesi; 6 sn zaman asiminda insana
  devir; barge-in sesi keser ve yalniz duyulan 30 karakter `interrupted` olarak
  saklanir; kesilen tura gec gelen cevap konusulmaz; devirden sonra agent susar
  (DB `voice_agent_silenced`, pgTAP).
- Yanlis fiyat/stok (unit): teklif yalniz saglayici verisinden; bilinmeyen SKU
  ve stoksuz urun reddedilir; FakeLlm ile agent dongusunde tool'a dayanan fiyat
  gecer, uydurulan fiyat/stok guvenli metinle degistirilir; schema
  `unitPriceMinor` argumanini reddeder; onay aninda fiyat veya stok degismisse
  yeniden onay istenir. Toplam DB'de yeniden hesaplanir (pgTAP).
- Payment side effect (unit + pgTAP + E2E): `prepare_checkout` saglayiciyi
  cagirmaz; saglayici oturumu onayla bir kez acilir, kart alani yok; redirect
  yalniz https ve izinli origin. Gercek harness sunucusunda: imzasiz, yanlis
  secret ve eski timestamp 401; satmayan site 404; imzali olay `paid` ve tek
  siparis; replay ayni sonuc, yine tek siparis/tek olay; `order_status` olayi
  `shipped`. Tutar uyusmazligi `review` (unit + pgTAP). Standart build'de dogru
  imzali olay bile 404 `COMMERCE_NOT_ENABLED`.
- Identity/access control (unit + pgTAP): siparis durumu yalniz ayni session,
  tenant ve sitede dogrulanmis iletisim hash'i eslesirse; baskasinin siparisi
  "bulunamadi" ile ayni cevap; kod baslatma 15 dk'da 3, dogrulama 5 deneme;
  anon/uye yazma, tenant B okuma, challenge tablosu select'i ve private helper
  cagrisi reddedilir.

## Bitis kriteri

Model fiyat/odeme uydurmaz: fiyat yalniz tool ciktisindan (cevap guard'i +
schema), odeme sonucu yalniz imzali saglayici olayindan. Yuksek riskli aksiyon
(saglayici checkout'u, siparis durumu) dogrulanmis tool/RPC ve ziyaretcinin acik
onayi veya dogrulanmis kimligiyle calisir.
