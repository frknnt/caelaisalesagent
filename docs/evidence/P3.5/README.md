# P3.5 kanıtı

## Kapsam

`/app/onboarding` launch checklist'i: site -> knowledge -> agent -> form ->
sonuç -> route -> test -> publish. Dört dikey template pack (ajans/danışmanlık,
B2B üretici, eğitim, B2B yazılım) ve sentetik demo veri. Adım durumu ve yayın
kapısı veritabanında (`onboarding_status`, `publish_onboarding`); preview kanıtı
append-only `onboarding_preview_evidence` tablosunda.

## Sonuçlar

- `CAEL_NEXT_DIST_DIR=.next-check npm run check`: format, lint, typecheck, 50
  dosya / 672 Vitest ve build PASS (yeni `tests/unit/onboarding.test.ts` 19/19).
- Sıfır DB (geçici 6552x stack'i, `tmp/p35-zero`): bütün migration'lar ve seed
  PASS. Yalnız yeni pgTAP dosyası çalıştırıldı: `onboarding_wizard_test.sql`
  35/35 PASS. DB tipleri bu stack'ten üretildi. Security ve performance advisor
  temiz.
- E2E (production build, gerçek Chrome): `tests/e2e/harness/onboarding.spec.ts`
  1/1 PASS (+ sign-in setup).

## Zorunlu testlerin karşılığı

| Test                                  | Kanıt                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Boş hesap ilk publish                 | E2E: yeni, boş organizasyon -> boş durum (375 px, axe, taşma yok) -> geçersiz hostname hatası -> pack seç, site + preview domain + anahtar -> demo knowledge, ingestion worker, onay -> agent draft -> form ve sonuç yayını -> `http` route reddi, `https` route (klavye ile Enter) -> preview kanıtı "Passed" -> publish. DB: agent yayında, run `published`, kanıt 1. 1440 px'te axe temiz. |
| Kritik adım atlanamaz                 | pgTAP: boş run, route eksik ve kanıt eksik yayın `55000 onboarding_step_missing` ile reddedilir. Tarayıcı kanıt yazamaz (RPC yalnız service role), viewer kanıt sahibi olamaz ve yayınlayamaz, editor site açamaz, tenant B run'ı göremez ve durumu okuyamaz, kanıt tablo sahibine bile silinemez/güncellenemez. E2E: kilitli adımlar "Locked". Unit: aradaki boşluk yayını kilitler.         |
| Template clone                        | pgTAP: aynı pack iki bağımsız site ve run üretir. E2E: ikinci site 1/8 adımla başlar, knowledge ve agent paylaşmaz. Unit: dört pack mevcut form/sonuç/agent doğrulayıcılarından geçer, demo veride iletişim bilgisi ve fiyat yok, agent AI olduğunu açıklar.                                                                                                                                  |
| Preview kanıtı saklanır               | pgTAP + E2E: soru, yanıt, sürüm, AI açıklaması ve geçti/kaldı saklanır; AI açıklamasız yanıt geçmez.                                                                                                                                                                                                                                                                                          |
| Lighthouse / ekran okuyucu / yavaş ağ | **Çalıştırılmadı** (aşağıda). Klavye: route formu Enter ile gönderildi; axe 375/1440 temiz.                                                                                                                                                                                                                                                                                                   |

## Denenemeyen

- Lighthouse, fiziksel ekran okuyucu ve yavaş ağ testi: kullanıcı limit
  nedeniyle bu oturumda atlattı. Bu yüzden P3.5 `ACTIVE`.
- Tam pgTAP turu ve smoke dışı E2E: aynı nedenle çalıştırılmadı.
- `onboarding-published-1440.png` kanıt etiketi düzeltmesinden ("earlier
  version" -> "current version") önce alındı; düzeltme `npm run check`
  build'inde var, E2E yeniden koşulmadı.
- Production domain doğrulaması, hosted Supabase, Safari/Firefox.

## Ekranlar

- `screenshots/onboarding-empty-375.png`
- `screenshots/onboarding-published-1440.png`
