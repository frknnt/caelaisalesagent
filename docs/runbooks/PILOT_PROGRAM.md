# P4.3 Pilot programi, haftalik review ve olay tatbikati

Arac ve rapor altyapisi `/app/pilot` altindadir. **Gercek pilot verisi yoktur;**
raporlar veri girilene kadar "No data yet" / "Sample too small" gosterir. Seed
ve E2E kayitlari `internal_test` olarak girilir ve hicbir kriteri saglamaz.

## Kohort ve kayit

- 10 gercek site, 3-4 dikey (`real_estate`, `health_beauty`, `education`,
  `professional_services`, `software_b2b`, `automotive`, `other`). Kaydi
  owner/admin acar (`register_pilot_site`); `evidence_kind` acikca
  `real_customer` secilir.
- Baseline form metrigi (`record_pilot_baseline`): donem, form goruntuleme,
  baslama, tamamlama, nitelikli lead; huni mantigi DB'de zorlanir.
- Kurulum suresi (`record_pilot_setup`): baslangic/bitis; hedef site basina
  `< 4 saat` (240 dk). Olculmeyen site kriteri gecmez.
- Kisisel veri yok: iletisim bilgisi, ad, e-posta veya telefon bu kayitlara
  yazilmaz (issue basligi ve gorusme notu dahil). Musteriyle iletisim bu
  araclarin disindadir; arac hicbir mesaj/e-posta gondermez.

## Pilot consent (P3.4 ile ayni alanlar)

`record_pilot_consent`: amac (`pilot_participation`, `feedback_interview`,
`case_study`), verildi/geri cekildi, metin surumu, kaynak, kaydeden, zaman.
Kayit degismez; geri cekme yeni satirdir. Son `feedback_interview` kaydi
`granted` degilse gorusme yazilamaz (`interview_consent_required`).

## Haftalik review (her pazartesi, site basina)

1. `/app/pilot?window=week` ac; "no data / sample too small" etiketlerine bak.
2. Metrikler: completion (lead olusan session / view session), nitelikli lead,
   booking, dossier kullanimi (satis geri bildirimi), yanlis/spam orani,
   baseline ile fark (yalniz >= 100 session ise).
3. Acik issue'larin sahibi ve durumu gozden gecirilir; `critical` olan hemen
   olay tatbikati adimlarina gider.
4. "Save weekly review" son 7 gunun rakamlarini degismez snapshot olarak saklar.

## Issue taxonomy ve owner

Kategori: `agent_quality`, `knowledge_gap`, `integration`, `security`,
`privacy`, `performance`, `widget_ux`, `billing`, `false_lead`, `other`. Siddet:
`low`, `medium`, `high`, `critical`. Her issue'nun bir owner'i vardir (workspace
uyesi). Cikis kriteri: gercek sitelerde `security` + `critical` sayisi **0**.

## Lead dogrulugu ve satis geri bildirimi

Satis rolu bir lead id'sine `valid | false_lead | spam`, geri bildirim
(`useful | neutral | not_useful | no_contact`) ve dossier kullanildi mi
bilgisini yazar. Yalniz izlenen (`lead` event'i olan) lead'e yazilabilir.

## Geri bildirim gorusmesi sablonu

Tarih; ucretli devam niyeti (`yes | maybe | no | undecided`); kullanim kolayligi
1-5; en buyuk engel (issue kategorisi); kisa not (kisisel veri yok). "4 ucretli
devam niyeti" = gercek sitelerin **son** gorusmesinde `yes`.

## Olay mudahale tatbikati (critical security)

Hedefler: tespitten **15 dk** icinde durdurma, **60 dk** icinde site sahibine
bildirim.

1. Tespit: zamani yaz. 2. Durdur:
   `set_agent_operation_mode(..., 'off', 'incident')` (editor ve ustu; acil
   durdurma ayrica `/app/agent`). 3. `security` + `critical` issue ac, owner
   ata. 4. Site sahibine bildir (arac disi, insan).
2. Kok neden, kanit ve duzeltme icin retrospektif yaz. 6. Duzeltme sonrasi once
   `shadow`, sonra gerekirse `automatic` (P4.2 gate'i gecerli).

`lib/pilot/incident-drill.ts` bir tatbikat kaydini bu limitlere gore
degerlendirir; `tests/unit/pilot-program.test.ts` ve `pilot_program_test.sql`
(issue + editor ile durdurma + audit) tatbikati kanitlar. **Canli musteriyle
tatbikat yapilmadi.**

## Kapanis

`/app/pilot` ust bolumu kriterleri gosterir; `Exit criteria met` yalniz 10
gercek site, 3-4 dikey, >= 4 ucretli devam niyeti, tum sitelerde kurulum < 4
saat ve 0 kritik guvenlik olayi varsa yazar. Cok organizasyonlu (musteri basina
workspace) toplam gorunumu bu task'ta yoktur; pilot siteleri tek bir workspace
(operator veya ajans) altinda kaydedilir.
