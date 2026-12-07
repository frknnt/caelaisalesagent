# ADR: Schema uyumlu flow canvas ve fail-closed template marketplace

- Tarih: 2026-12-07
- Durum: Kabul edildi
- Task: P6.3

## Baglam

P6.3 message/field/condition/tool/result/route node'lari, draft validation,
simulator, version diff ve tenant-safe template marketplace ister. Mevcut P2.1
conversion schema renderer'lari bozulmamalidir. Tool node'u connector'in yetki,
onay, outbox ve idempotency katmanlarini atlayamaz; public template otomatik
guvenlik taramasi ve bagimsiz insan review'u olmadan listelenemez.

## Karar

- Canvas ayri bir form semasi degildir. Message, field ve condition node'lari
  mevcut `conversion_schema_versions.definition` kaynagindan turetilir;
  `flow_canvas_overlays` yalniz immutable node konumlari ile connector/result/
  rubric referanslarini tutar. Save/publish/rollback mevcut P2.1 version
  RPC'leri uzerinden gider.
- Graph kontrolu deterministiktir: renderer sirasi graph'a cevrilir; condition
  data edge'leri cycle, erisilebilirlik ve Finish'e yol kontrollerine girer.
  Ayni kurallar TypeScript'te erken geri bildirim, DB'de otoriter save/publish
  guard'i olarak uygulanir.
- Tool node'u bir `connector_configs` referansidir; canvas veya simulator tool'u
  calistirmaz. Simulator saf dry-run trace uretir. Gercek side effect mevcut
  connector delivery worker'i, permission, onay ve idempotent outbox disinda
  olusamaz.
- Template snapshot'i schema definition ile yalniz schema-node konumlarini
  tasir. Connector/result/rubric binding'leri ve tenant ID'leri cikartilir.
  Clone/update her zaman hedef tenant'ta normal bir draft schema olusturur;
  insan publish etmeden ziyaretciye cikmaz.
- Template icerigi guvenilmez veridir. DB taramasi secret/token, script/HTML,
  hidden control, insecure URL, unsafe regex ve public template icin PII/ tenant
  URL bulgularini fail-closed engeller. Finding kaydi eslesen metni degil yalniz
  kod ve sayiyi tutar. Public version ancak yazar organizasyonuna uye olmayan
  `marketplace_reviewers` kullanicisi tekrar tarayip onaylarsa listelenir.
- RLS ve grants birlikte daraltildi: browser yalniz gorunur satirlari okur, tum
  mutasyonlar authenticated guarded RPC'dir; reviewer listesi yalniz service
  role tarafindan insert/delete edilir. Template/event/version kayitlari
  immutable veya append-only'dir.

## Alternatifler

- Canvas icin paralel bir runtime semasi: reddedildi; dort renderer ve acik
  session version sabitlemesini ayirirdi.
- Tool node'unu simulatorde veya canvas publish'inde calistirmak: reddedildi;
  onay ve idempotency katmanlarini atlayan yan etki riski yaratirdi.
- Public template'i scan gecince otomatik listelemek: reddedildi; guvenilmeyen
  copy/route icerigi icin bagimsiz insan review'u bitis kriteridir.

## Sonuclar ve riskler

Canvas mevcut schema sozlesmesini ve renderer'lari degistirmez. Template scan
kural tabanlidir; bilinmeyen bir secret/malware kalibi yeni append-only kural
gerektirir. Tool binding'leri tasarim referansidir; runtime otomasyon motoru bu
task'in kapsami degildir. Gercek connector teslimi mevcut connector runbook'una
gore yapilir.

## Geri alma

Yayinlanan form eski immutable version'a rollback edilir. Template yayininda
review reddedilir veya yeni guvenli version onaylanir; audit satirlari silinmez.
Migration uygulanmissa eski migration degistirilmez; yeni append-only migration
ile RPC execute grant'leri geri cekilir ve marketplace listesi kapatilir.
