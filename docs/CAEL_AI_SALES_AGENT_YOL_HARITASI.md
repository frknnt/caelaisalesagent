# Cael AI Sales Agent - Canli Yol Haritasi

Bu dosya task durumlarinin, `NEXT_TASK` alaninin ve degismez uygulama kurallarinin canli kaynagidir. Ayrintili task spesifikasyonlari `docs/reference/CAEL_AI_SALES_AGENT_YOL_HARITASI_2026.pdf` icindedir. Bir task'in teslimleri, zorunlu testleri, bitis kriteri ve ozel kurallari PDF'deki ilgili sayfa tamamen okunmadan o task icin "eksiksiz kapsam" verilemez.

## Mevcut durum

- Aktif task: `P1.1`
- Parite güvenlik filtreleri DONE, 2026-12-18 (E2E spec 2/2 geçti). Site başına IP/CIDR, ülke, spam ve konu dışı (kural tabanlı) filtre; panelde Temsilci › Güvenlik filtreleri. Sunucu bootstrap ve oturum isteklerinde engelli ziyaretçiye tek tip 403 veriyor; spam ve konu dışı mesaj kaydedilmiyor, modele gitmiyor, kredi harcamıyor; sayaç sebebi PII'siz tutuyor. pgTAP 24/24, Vitest 1196/1196.  `docs/evidence/security-filters/README.md`
- Parite paket bayrakları DONE, 2026-12-18. Canlı sohbet, hafıza ve analiz plana bağlandı; kapalı bayrakta sayfa kilitli (owner/admin için Planı yükselt), action/CSV ve site trigger'ı reddediyor, widget özelliği kapalı sayıyor. Mevcut planların hepsi açık. pgTAP 181/181 (ilgili 5 dosya), Vitest 1170/1170, E2E 6/6 (375/1440 px). `docs/evidence/plan-flags/README.md`
- Denetim F09 ve F12 DONE, 2026-12-18. Önceki hedefli Chrome kanıtı 22/22. Kapanışta biçim, lint, tip kontrolü ve Vitest 1164/1164 geçti. pgTAP yükseltme ve sıfır DB 1764/1764. Bu kapanışta E2E tekrarlanmadı.
- Denetim F10 DONE, 2026-12-18. Tek aktif satır P1.1. Dış onaylar, eksik kabul testleri ve P3.4 envanter kontrolünün sonucu ilgili satırlarda belirtildi. Önceki teslimlerin tarihli kanıtları korundu.
- E2E bakımı DONE, 2026-12-18. 14 kırmızı ayrı oturumlarda kapandı (e4d558d, d4fb1c9, 1638e2c, 609c068, 6a3b578). Tam tur (NODE_OPTIONS=--max-old-space-size=4096, 19 dk 45 sn) 307 testte 305 geçti; kalan domain-lock ve mobil performans 158bf21 ile kapandı, hedefli tekrar 37/37. Mobil açılış p95 989 ms, sınır 1000: marj dar. Derleme bellek yetersizliğinde 0xC0000409 ile çökebiliyor. P4.4 BLOCKED ve NEXT_TASK değişmedi.
- Denetim F07 (P1) DONE, 2026-12-17. Widget reddi artık sessiz değil: tanınan anahtarın reddi nedeniyle (iptal, süre, izinsiz alan adı, kapalı site) PII'siz saatlik sayaçta tutuluyor, ziyaretçi yine tek tip 403 alıyor. Owner/admin genel bakış ve Test ve yayın'da kırmızı uyarı, son 24 saat red özeti ve yeni canlı anahtar düğmesi görüyor. pgTAP yükseltme ve sıfır DB 1680/1680, key-health E2E 375/1440 px geçti. `docs/evidence/F07/README.md`
- Denetim F06 (P1) DONE, 2026-12-16. İç plan dokuz metrikte sonlu: ChatLab Universal Start esasıyla 2.400 yanıt kredisi, 2 asistan, 2 kullanıcı ve altı teknik sınır. Mevcut kullanımlar korunuyor. Stok sayaçları kayıt eklendikten sonra çalışıyor. Temiz HEAD'de yükseltme 1644/1644, sıfır DB 1653/1653, E2E 11/13 (2 HEAD'in eski abonelik testi). Abonelikteki kredi satırı abonelik ekranı işiyle gelecek. `docs/evidence/F06/README.md`
- Denetim F05 (P1) DONE, 2026-12-16. Test önekli planlar gizlendi ve yayınları DB kısıtı, yönetim formu ve katalog okuyucusuyla engellendi. Fiyat sayfası ve müşteri planlarında 375/1440 px doğrulandı. `docs/evidence/F05/README.md`
- Denetim F08 (P1) DONE, 2026-12-16. Yanıt kredisi ve model çarpanı eklendi: Haiku 1, Sonnet 10 kredi. Kredi bitince model çağrılmadan insana devrediliyor. Bilinmeyen model reddediliyor. Aynı yanıtın eşzamanlı tekrarı çift kredi veya yanlış devir üretmiyor. Abonelik ekranında kalan kredi görünüyor. Paket kredilerini F06 atayacak. `docs/evidence/F08/README.md`
- Denetim F04 (P1) DONE, 2026-12-18. Eğitim formları seçili siteyi koruyor; metin, soru-cevap, bağlantı, dosya, hata ve başka tenant reddi E2E ile geçti (4/4). Önceki Storage 503 sağlıksız yerel konteynerdendi. Kanıt: `docs/evidence/F04/README.md`.
- Denetim F02 (P0) DONE, 2026-12-18. Yerel eğitim kuyruğu boşaldı. Gerçek model ve eksik sağlayıcı senaryoları mobil ve masaüstünde geçti. Biçim, lint, typecheck ve SQL paketi geçti (yerel geliştirme verisine bağlı profiles_rls_test 2 kontrolü hariç, F02 dışı). `docs/evidence/F02/README.md`
- Denetim F01 (P0) BLOCKED, 2026-12-15. Anthropic Messages adaptoru, widget ve iyilestirme taslaklari baglandi. Gercek kaynakli yanit ve maliyet kaniti ucretli test onayini bekliyor. `docs/evidence/F01/README.md`
- NEXT_TASK: `P1.1` — Bilgi kaynakları için eksik kapanış kanıtlarını tamamla. Demo kapısı açık.
- Durum özeti (2026-12-18). P1.1 tek aktif iş. Pilot kapısı tam E2E sonucunu, SaaS kapısı erişilebilirlik ve canlı ölçümleri, üretim kapısı saha ve kurtarma kanıtlarını bekliyor. P5.1–P5.4, P6.2 ve P6.3 kendi teslim kapsamlarında tamamlandı.
- Son tamamlanan numaralı task: `P7.2` (2026-12-15, plan ve ek paket yönetimi). Katalog ve abonelik takip işi ayrı.
- Release kapisi: Demo (P1.1 kapanis kanitini bekliyor)
- Baslangic tarihi: 2026-11-20

## Urun siniri

Kapsam yalniz Cael'in bagimsiz, web-first AI Sales Agent SaaS urunudur. Embedra markasi, bayi hiyerarsisi, Embedra CRM dosyalari ve mevcut Meta entegrasyonlari kapsam disidir.

## Release kapilari

| Kapi | Hedef | Gerekli task'lar | Agresif solo sure |
|---|---|---|---|
| Demo | Siteye embed edilen kaynakli AI agent | P0.1-P0.5, P1.1-P1.4 | 10 is gunu |
| Pilot | Form/chat state, result, dossier, booking | P1.5-P2.7 | Toplam 6 hafta |
| Satilabilir SaaS | Tenant, billing, KVKK, onboarding, eval | P3.1-P4.2 | Toplam 10-12 hafta |
| Production | 10 site pilotu, runbook, restore | P4.3-P4.4 | 12+ hafta |
| Moat | Revenue loop, experiment, AI iyilestirme | P5.1-P5.4 | Ay 3-5 |
| Expansion | Meta, voice, e-ticaret, marketplace | P6.1-P6.3 | Ay 5-8 |

Sureler tam zamanli deneyimli tek gelistirici icin agresif tahmindir; garanti degildir.

## Kritik sira

1. P0.1 -> P0.2 -> P0.3 -> P0.4 -> P0.5
2. P1.1 -> P1.2 -> P1.3 -> P1.4
3. P1.5 -> P1.6
4. P2.1 -> P2.2 -> P2.3 -> P2.4
5. P2.5 -> P2.6 -> P2.7
6. P3.1 -> P3.2 -> P3.3 -> P3.4 -> P3.5
7. P4.1 -> P4.2 -> P4.3 -> P4.4
8. P5.1 -> P5.2 -> P5.3 -> P5.4
9. P6.1 -> P6.2 -> P6.3

Bir task blocked ise yalniz bagimliligi tamamlanmis baska bir task'a gecilebilir. Task kodu atlanmaz veya kanitsiz `DONE` yazilmaz. Ozellikle P2.3, P2.1/P2.2 olmadan; P5.2, P3.2/P5.1 olmadan; P6 kanallari P1 cekirdegi olmadan baslamaz.

## Durum degerleri

- `NOT STARTED`: Henuz baslanmadi.
- `ACTIVE`: Uzerinde calisilan tek task. Ayni anda yalniz bir task bu durumda olabilir.
- `BLOCKED`: Dis bagimlilik veya karar bekleniyor; nedeni yazilir.
- `DONE`: Bitis kriteri ve test kaniti saglandi.
- `DEFERRED`: Silinmedi; sonraki release'e bilincli tasindi.

## Task tablosu

| Kod | Faz | Baslik | Durum | PDF sayfa | NEXT / Ozet |
|---|---|---|---|---:|---|
| P0.1 | F0 - Temel | Repo, UI tasarim sistemi ve CI | DONE | 9 | 2026-11-21; temiz kurulum, kalite kapilari ve 15 production browser testi yesil |
| P0.2 | F0 - Temel | Supabase, tenant semasi ve RLS | DONE | 10 | 2026-11-21; zero/upgrade migration, 72 pgTAP testi ve iki advisor kontrolu yesil |
| P0.3 | F0 - Temel | Auth, RBAC ve tenant context | DONE | 11 | 2026-11-21; SSR auth, beş rol, session-aware RLS, invite ve IDOR koruması yeşil |
| P0.4 | F0 - Temel | Test, sahte servisler ve observability | DONE | 12 | 2026-11-24; agsiz 267 unit+component, 162 pgTAP ve 60 E2E testi yesil, hata kaniti ve append-only audit/metrik semasi kuruldu |
| P0.5 | F0 - Temel | Embed script, domain kilidi ve public session | DONE | 13 | 2026-11-24; izinli sitede widget 1 sn altinda kullanilabilir, baska domain ve gecersiz token reddedilir; 473 unit+component, 299 pgTAP ve 166 E2E testi yesil |
| P1.1 | F1 - Agent | Bilgi kaynaklari ve ingestion kuyrugu | ACTIVE | 14 | Kod mevcut. Zorunlu kapanış kanıtları ve P1.1 ilerleme kaydı eksik. |
| P1.2 | F1 - Agent | Retrieval, kaynak gosterme ve freshness | DONE | 15 | 2026-11-26; tenant/site filtreli hybrid retrieval, kanit sozlesmesi, kaynak yasam dongusu ve freshness/reindex akislari; 492 unit+component, 370 pgTAP ve P1.2 E2E kapilari yesil |
| P1.3 | F1 - Agent | LLM provider adaptoru ve agent dongusu | DONE | 16 | 2026-11-26; provider-bagimsiz port/config/registry, retry+circuit breaker, surumlu prompt, dogrulanan tool dongusu, gunluk butce ve emergency stop; 518 unit+component (26 yeni agent testi) ve build yesil |
| P1.4 | F1 - Agent | Widget konusmasi ve session hafizasi | DONE | 17 | 2026-11-26; anonim kimlik, konusma/mesaj, idempotent tek cevap, SSE streaming, retry, feedback, onerilen sorular, consent-aware hafiza, deterministik ozet, spam/limit ve kaynakli demo agent; 537 unit+component, sifir DB 422 pgTAP, tam E2E 177/177 ve failure-proof yesil |
| P1.5 | F1 - Agent | Inbox, insan devri ve canli takip | DONE | 18 | 2026-11-27; atomik devralma ve bot susturma, baglamli canli inbox, SLA/e-posta outbox'i; 543 unit+component, sifir DB 458 pgTAP ve P1.5 E2E yesil |
| P1.6 | F1 - Agent | Agent ayarlari, preview ve versioning | DONE | 19 | 2026-11-28; tenant-safe immutable draft/publish/rollback, yan etkisiz preview ve runtime limitleri; 554 test, 485 pgTAP ve P1.6 E2E yesil |
| P2.1 | F2 - Conversion Studio | Conversion schema ve form editor | DONE | 20 | 2026-12-01; surumlu ortak schema, no-code editor, server/DB guard, 575 test, 535 pgTAP ve P2.1 + smoke Chrome kapisi yesil |
| P2.2 | F2 - Conversion Studio | Dort renderer: chat, inline, modal, standalone | DONE | 21 | 2026-12-01; tek schema ile chat/inline/modal/standalone, ortak payload+validation, iframe tema izolasyonu, yuzey bazli completion; root check 575 test, sifir DB 535 pgTAP, P2.2 + smoke Chrome 9/9 yesil. `docs/evidence/P2.2/` |
| P2.3 | F2 - Conversion Studio | Shared state ve progressive prefill | DONE | 22 | 2026-12-01; session field store (source+confidence), kural + dogrulanan model extraction, frame uzerinden chat<->form sync, review ekrani; kritik alan (email/phone/date/budget) onaysiz completion DB'de reddedilir. check 586 test, sifir DB 562 pgTAP, P2.2+P2.3+smoke Chromium 13/13. `docs/evidence/P2.3/` |
| P2.4 | F2 - Conversion Studio | Sayfa, UTM ve proaktif tetikleyiciler | DONE | 23 | 2026-12-02; minimize sayfa/kampanya baglami, consent-aware page/dwell/scroll/return/exit tetikleri ve schema/result mapping; 591 test, 587 pgTAP, P2.4+smoke Chrome 9/9 yesil. `docs/evidence/P2.4/` |
| P2.5 | F2 - Conversion Studio | Instant Result template sistemi | DONE | 24 | 2026-12-02; uc dikeyde session-bagli deterministik guvenli sonuc, PII/risk kapilari ve download/private-share/consent-email; 600 test, 617 pgTAP ve Chrome entegrasyonu yesil. `docs/evidence/P2.5/` |
| P2.6 | F2 - Conversion Studio | Qualification, Lead Dossier ve Action Router | DONE | 25 | 2026-12-02; deterministik rubric/score/evidence, consent ve RBAC kapili idempotent route, tek ekran dossier; 607 test, 642 pgTAP ve Chrome kapilari yesil. `docs/evidence/P2.6/` |
| P2.7 | F2 - Conversion Studio | Randevu, webhook ve ilk CRM connector | BLOCKED | 26 | P2.7 teslimleri mevcut. Pilot için tam E2E yeşil olmalı. 18 Aralık tam turunda 285 geçti, 14 başarısız, 3 çalışmadı. `docs/evidence/P2.7/` |
| P3.1 | F3 - SaaS | Ajans workspace, multi-client ve white-label | DONE | 27 | 2026-12-04; agency→client→site, bağımsız clone, white-label, onay/readonly ve tenant-safe portfolio; 620 Vitest, 726 pgTAP ve Chrome kapıları yeşil. `docs/evidence/P3.1/` |
| P3.2 | F3 - SaaS | Event modeli, funnel ve rapor | DONE | 28 | 2026-12-04; idempotent PII-free ledger, ayni ham veriden funnel/journey/CSV/aylik rapor; 628 Vitest, 747 pgTAP ve Chrome kapilari yesil. `docs/evidence/P3.2/` |
| P3.3 | F3 - SaaS | Plan, kota, usage ve billing | DONE | 29 | 2026-12-05; DB seviyesinde entitlement, birikimli stok/donemsel akis ledger, kalici alert, idempotent webhook, kota handoff ve tenant cost reconciliation; 632 Vitest, 822 pgTAP ve P3.3 E2E yesil. `docs/evidence/P3.3/` |
| P3.4 | F3 - SaaS | KVKK, guvenlik, retention ve veri haklari | DONE | 30 | 2026-12-18 envanter regresyonu kapandı. `privacy_data_rights_test.sql` #10 ve pgTAP 1764/1764 geçti. Ayrı bulgu olarak dışa aktarmada düzeltme bağlantısı ve SSS kaynağı yok. Silmede sohbet bağlantıları kesilir, SSS kaynağı kalır. Önceki teslim 2026-12-05; hash'li 30 gunluk KVKK talep akisi, tenant-filtreli silme ve analitik anonimlestirme, fail-closed Storage silmesi, imzali 7 gun/3 indirme export linki, idempotent retention job, denetimli destek erisimi, consent ledger, taslak `/kvkk` ve `/ai-disclosure`; 650 Vitest, 938 pgTAP ve P3.4 E2E 12/12 yesil. `docs/evidence/P3.4/` |
| P3.5 | F3 - SaaS | Onboarding, template pack, a11y ve performans | BLOCKED | 31 | Erişilebilirlik ve performans kabulü için Lighthouse, ekran okuyucu ve yavaş ağ kanıtları eksik. |
| P4.1 | F4 - Kalite | Golge mod ve insan duzeltme dongusu | BLOCKED | 32 | Yerel gölge mod testleri yeniden doğrulanmalı. 100+ gercek pilot konusmasi kabul/duzenleme/red raporu bekleniyor. `docs/evidence/P4.1/` |
| P4.2 | F4 - Kalite | Eval set, adversarial test ve release gate | BLOCKED | 33 | Kod tamam; gercek API olcumu kullanici onayi ve anonim gercek veri bekliyor. `docs/evidence/P4.2/` |
| P4.3 | F4 - Kalite | 10 site pilotu ve donusum dogrulamasi | BLOCKED | 34 | 2026-12-05; araclar ve rapor tamam; 10 gercek pilot site, 4 ucretli devam niyeti ve kurulum suresi saha kaniti bekliyor |
| P4.4 | F4 - Kalite | Production launch, backup ve support runbook | BLOCKED | 35 | 2026-12-06; yerel hazirlik ve test araclari tamam, restore drill/tam E2E kirmizi; gercek deploy, production restore ve incident tatbikati icin acik onay/hosted hesap bekleniyor. `docs/evidence/P4.4/` |
| P5.1 | F5 - Moat | CRM outcome, won/lost ve revenue sync | DONE | 36 | 2026-12-06; immutable CRM/manual event ledger, deterministik precedence + conflict audit, imzali webhook + pull + manuel fallback, lead/session/schema/variant atfi, qualified lead -> revenue raporu ve eksik/stale sync uyarisi; 1085 pgTAP, 721 Vitest ve P5.1 E2E yesil. `docs/evidence/P5.1/` |
| P5.2 | F5 - Moat | Experiment engine ve question-level CRO | DONE | 37 | 2026-12-06; DB tarafli sticky hash assignment (visitor/session), exposure-gated ve otoriter ledger'lardan (analytics + CRM) turetilen conversion, start'ta version freeze, pause/rollback, sample guard + guven notu, owner/admin onayli kazanan; 60 pgTAP (toplam 1145), 740 Vitest ve P5.2 E2E 4/4 yesil. `docs/evidence/P5.2/` |
| P5.3 | F5 - Moat | Insan onayli iyilestirme ve prompt-to-form | DONE | 38 | 2026-12-06; prompt -> dogrulanmis taslak schema/rubric/result template (guarded LLM, demo adaptor), analytics darbogazi -> kanitli oneri (min 30 sample), degismez proposal + diff + DB tarafli otoriter risk, insan onayli publish (risk onayi + not, high risk owner/admin) mevcut schema versioning ile, template kalite eval'i ve rollback; 52 pgTAP, 764 Vitest ve P5.3 E2E 3/3 yesil. `docs/evidence/P5.3/` |
| P5.4 | F5 - Moat | Knowledge conflict ve otomatik yeniden egitim | DONE | 39 | 2026-12-06; per-source tazelik takvimi, recrawl/reindex'te onayli versiyon sabit kalir (degisen icerik candidate + change review + etki onizlemesi), silinmis sayfa fail-closed kaldirma review'i, insan onayli (high risk owner/admin + risk onayi + not) yeniden egitim ve rollback; deterministik fiyat/celiski tespiti (runtime handoff + rapor), cevapsiz soru konu kumeleri ve bilgi boslugu raporu; 61 pgTAP (knowledge ile 133), 780 Vitest ve P5.4 E2E 3/3 yesil. `docs/evidence/P5.4/` |
| P6.1 | F6 - Genisleme | WhatsApp ve Instagram kanal adaptorleri | BLOCKED | 40 | Uygulamaya başlanmadı. Meta ve hukuk onayı bekleniyor. |
| P6.2 | F6 - Genisleme | Voice/phone ve e-ticaret aksiyonlari | DONE | 41 | 2026-12-06; saglayicidan bagimsiz voice/commerce adaptorleri ve deterministik harness saglayicisi; AI aciklamasi + consent'li transcript + insana devir, sanal saatle latency/barge-in; katalog/oneri/fiyat-stok tool'lari server truth, cevap fiyat guard'i, iki adimli onay + yalniz provider redirect (kart verisi yok), imzali/idempotent odeme olayi, dogrulanmis kimlikle siparis durumu; 58 pgTAP, 805 Vitest ve P6.2 E2E yesil; gercek saglayici yok. `docs/evidence/P6.2/` |
| P6.3 | F6 - Genisleme | Advanced flow canvas ve template marketplace | DONE | 42 | 2026-12-07; mevcut conversion schema uzerinde deterministik canvas/simulator/diff, tenant-safe clone/update ve scan + bagimsiz review kapili marketplace; 75 pgTAP, 820 Vitest ve P6.3 E2E yesil. `docs/evidence/P6.3/` |
| P7.1 | F7 - Operasyon | Cael yonetim paneli (platform admin) | BLOCKED | - | 2026-12-14; `/admin` ayri kabuk, `private.platform_staff` rolleri (yonetici/destek/faturalama), zorunlu TOTP (AAL2), yalniz RPC ile musteri listesi/detay, plan ve ozel limit, pilot durumu, sablon incelemesi, yayin kapisi, sureli destek erisimi; her yazma gerekce kodu + gerekceyle degismez Cael kaydina ve musterinin denetim kaydina gider. Acik: pilot veri girisinin musteri panelinden tasinmasi (ayri guvenlik karari). Runbook `docs/runbooks/CAEL_YONETIM_PANELI.md` |
| P7.2 | F7 - Operasyon | Plan, fiyat ve ek paket yonetimi | DONE | - | 2026-12-15; `/admin/plans` (yeni plan, fiyat kurus/TRY/KDV haric ve fiyat kilidi, ozellik listesi, gorunurluk/gizli plan, onerilen, limitler, onizleme) ve `/admin/addons` (paket tanimlari, aylik anlik ust sinir, onay bekleyenler, faturalanacaklar). `/pricing` ve `/app/plans` fiyati yalniz `public_plan_catalog`'dan okur; sahip/yonetici fiyat onayiyla bir donemlik ek paket alir. Sistem testi 5–6 takip işi BLOCKED (biçim kontrolü ve veri saklama envanteri testi açık). Statik katalog ve deneme alani kaldirildi. Abonelikte kilitli fiyat ve gecerli limitler, plan beklerken yalniz kullanim gosterilir. Karar `docs/decisions/ADR-20261215-plan-fiyat-ve-ek-paket-yonetimi.md` |

## Degismez kurallar

`AGENTS.md` icindeki "Degismez urun ve kod kurallari" her task icin baglayicidir. Buna ek olarak:

- Bir oturumda yalniz bir task kodu uygulanir.
- Test kaniti olmadan task `DONE` olmaz.
- Roadmap satirinda `DONE` icin tarih ve tek cumle kanit yazilir; ayrinti ilerleme dosyasinin sonuna eklenir.
- `BLOCKED` ve `DEFERRED` satirlari silinmez.
- Sonraki-faz ozelligi kuyruktan silinmez; dogru release kapisinda gorunur kalir.
- Gercek ucretli API, production deploy, commit, push ve destructive islem kullanicinin acik talimatini gerektirir.

## Durum guncelleme protokolu

1. Uygulama baslarken yalniz secili task `ACTIVE` yapilir.
2. Zorunlu test ve bitis kriterleri kanitlaninca satir `DONE` olur; tarih ve tek cumle kanit eklenir.
3. Ayrintili kayit `docs/CAEL_AI_SALES_AGENT_ILERELEME_NOTLARI.md` dosyasinin sonuna eklenir.
4. Bagimliligi tamamlanmis siradaki tek task `NEXT_TASK` yapilir.
5. Task dis nedenle tamamlanamiyorsa `BLOCKED` yazilir ve neden hem tabloda hem ilerleme notunda belirtilir.

## Dosya adi notu

PDF'nin P0.1 sayfasinda bir yerde `docs/CAEL_AI_AGENT_YOL_HARITASI.md` kisaltilmis adi gecmektedir. Repository'deki kanonik dosya adi `docs/CAEL_AI_SALES_AGENT_YOL_HARITASI.md` olarak sabitlenmistir.
