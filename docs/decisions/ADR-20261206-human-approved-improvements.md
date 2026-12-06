# ADR: Insan onayli iyilestirme taslaklari ve prompt-to-form

## Baglam

P5.3 iki kaynaktan form iyilestirmesi ister: operator prompt'undan AI taslagi
(schema, rubric, result template) ve analytics darbogazindan oneri. Bitis
kriteri: AI yalniz taslak uretir; yayin insan onaylidir ve her degisiklik
version/diff tasir. Mevcut P2.1 schema versioning, P3.5 template pack ve P1.3
LLM adaptoru yeniden kullanilir; paralel bir yayin sistemi kurulmaz.

## Karar

- Taslaklar `improvement_proposals` tablosunda tutulur; satir yalniz
  `create_improvement_proposal` RPC'siyle (imzali owner/admin/editor) olusur.
  Icerik (definition, rubric, template, diff, risk, kalite, kanit, generator,
  `content_hash`) olustuktan sonra degistirilemez; durum gecisleri draft ->
  rejected/published, published -> rolled_back ile sinirlidir.
  `improvement_proposal_events` append-only karar ledger'idir.
- Yayin `publish_improvement_proposal` ile ve icinde mevcut
  `save_conversion_schema_draft` + `publish_conversion_schema_version`
  cagrilarak yapilir; yani her yayin yeni bir `conversion_schema_versions`
  satiridir. Rollback `rollback_conversion_schema_version` ile onceki yayina
  doner.
- Otomatik yayin yoktur: publish/reject/rollback yalniz `authenticated`'a grant
  edilir ve `auth.uid()` + rol ister; service_role ve anon execute yetkisizdir.
  LLM hata/timeout/refusal/butce/emergency stop durumunda proposal satiri bile
  yazilmaz.
- Risk otoriter olarak DB'de yeniden hesaplanir (`consent_changed`,
  `sensitive_field` high; `file_upload`, `redirect_changed` medium). Istemcinin
  gonderdigi bayraklar dusurulemez; DB kodlari zorla eklenir. High risk yalniz
  owner/admin yayinlar; her risk kodu tek tek onaylanmali; inceleme notu (>=5)
  zorunlu; kalite `passed` olmali; taban yayin degistiyse (`stale`) veya formda
  acik draft varsa yayin reddedilir.
- Analytics onerisi kanitsiz olusamaz: DB `metric`, `sampleSize >= 1` ve
  `window` ister; uygulama minimum 30 ziyaretci ve %35 drop-off esigi altinda
  taslak uretmez. Sunucu aksiyonu analizi kendisi yeniden calistirir, kanit
  tarayicidan alinmaz.
- Model cikisi guvenilmez veridir: operator istegi `<operator_request>` icinde
  veri olarak gider; JSON cikisi schema/rubric/template dogrulamasindan gecmeden
  kullanilmaz. Ucretsiz `demo` adaptoru ayni dogrulama yolundan gecen
  deterministik taslak uretir.

## Alternatifler

- Taslagi dogrudan `conversion_schema_versions` draft'i olarak yazmak:
  reddedildi; risk/kalite/kanit ve karar ledger'i icin yer yok, acik draft'lar
  editorle cakisir.
- Kaliteyi DB'de hesaplamak: ertelendi; kontroller TS'te, DB yalniz `passed`
  bayragini zorunlu tutar (bilinen sinir).

## Sonuclar

- Rubric ve result template proposal icinde incelenmis artefakt olarak kalir; bu
  task'ta yalniz form schema yayinlanir.
- Geri alma: migration append-only oldugundan yeni bir migration ile tablolar ve
  RPC'ler kaldirilabilir; yayinlanmis form versiyonlari P2.1 tablolarinda kalir.
