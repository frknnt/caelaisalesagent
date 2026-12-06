# Runbook: Insan onayli iyilestirmeler ve prompt-to-form (P5.3)

## Prompt'tan taslak

1. `/app/improvements` -> "Draft a form from a prompt": istek (10-2000 karakter)
   ve yeni form adi girilir (owner/admin/editor).
2. Sunucu tek bir guarded LLM cagrisi yapar (`purpose=improvement_draft`,
   timeout, cagri basi maliyet tavani, gunluk/plan butcesi, emergency stop).
   Hata, refusal, timeout veya gecersiz JSON/schema durumunda hicbir satir
   yazilmaz ve ekranda "Nothing was saved" mesaji gorunur.
3. Gecerli taslak proposal olarak kaydedilir: diff, risk bayraklari, kalite
   puani, rubric ve result template incelenir. Ziyaretci icin hicbir sey
   degismez.

## Analytics onerisi

- "Bottlenecks and suggestions" son 30 UTC gunun `field` olaylarindan drop-off
  hesaplar. 30 ziyaretci altinda yalniz "low sample" gosterilir. Iletisim
  sorulari icin otomatik degisiklik onerilmez (copy review).
- "Create draft for <field>" analizi sunucuda yeniden calistirir; kanit (metric,
  oran, pay/payda, sample, pencere) proposal'a yazilir.

## Onay ve yayin

- Her risk kodu "I reviewed ..." ile onaylanir, inceleme notu yazilir, "Approve
  and publish" yeni bir form versiyonu yayinlar. Acik oturumlar kendi
  versiyonlarini korur.
- High risk (consent, hassas veri) yalniz owner/admin yayinlar.
- Hata kodlari: `improvement_risk_unacknowledged`,
  `improvement_high_risk_requires_admin`, `improvement_quality_failed`,
  `improvement_note_required`, `improvement_proposal_stale` (form bu arada
  degisti: yeni taslak olusturun), `improvement_draft_in_progress` (formun
  editorde acik draft'i var).

## Rollback

- Yayinlanmis proposal kartinda "Rollback reason" + "Roll back": form onceki
  yayin versiyonuna doner. Yeni form olusturan taslakta onceki versiyon
  olmadigindan rollback yoktur (`improvement_rollback_unavailable`); formu
  editorde kapatin.

## Acil durdurma

- `LLM_EMERGENCY_STOP=true` taslak uretimini durdurur; inceleme, yayin ve
  rollback calismaya devam eder.
