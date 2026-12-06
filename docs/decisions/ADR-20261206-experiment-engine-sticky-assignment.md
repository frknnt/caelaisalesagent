# ADR: Experiment engine, sticky assignment ve insan onayli kazanan

## Baglam

P5.2 soru duzeyinde (tek form sorusu) CRO deneyi ister. Ayni kisi iki varyant
gorurse, conversion yanlis varyanta yazilirsa, deney ortasinda konfigurasyon
degisirse veya dusuk sample'da "kazanan" ilan edilirse sonuc yanlis kesinlik
verir. Birincil metrik qualified lead veya won revenue, ikincil metrik form
completion ve booking'dir.

## Karar

- Varyant secimi DB'dedir: `bucket = sha256(salt:kind:subject)` ilk 32 bit mod
  10000; varyantlar control once, sonra `variant_key` (collate "C") sirasiyla
  kumulatif agirlikla secilir. `lib/experiments/assignment.ts` ayni kuralin
  referans kopyasidir; ortak test vektoru (3789) unit ve pgTAP'te ayni.
- Subject: widget session bilinen visitor'a bagliysa `visitor`, degilse
  `session`. `(experiment, kind, subject)` unique oldugu icin bir kisi tek
  varyant tutar; widget body'si yalniz soru anahtari tasir, varyant secemez.
- Exposure session basina bir kez yazilir. Conversion yalniz otoriter
  ledger'lardan (`analytics_events`: qualified lead, form completed, booking;
  `crm_opportunities`: won revenue) turetilir; ayni tenant/site, exposure'i olan
  session ve `occurred_at >= exposed_at` sarti vardir. Varyant her zaman
  assignment'tan gelir.
- Start'ta konfigurasyon `config_hash` ile dondurulur; trigger'lar variant ve
  deney alanlarini, ledger satirlarini degistirmeyi reddeder. Degisiklik yeni
  `version` draft'idir; ayni key ve ayni soru icin tek canli (running/paused)
  versiyon vardir.
- Pause ve rollback'te herkes control'u (yayindaki soru) gorur, yeni assignment
  veya exposure yazilmaz. Rollback terminaldir ve gerekce zorunludur.
- Kazanan yalniz imzali owner/admin tarafindan, her varyant `min_sample` exposed
  esigini gectiginde, not ve belirsizlik onayi ile yayinlanir; service_role
  execute yetkisine sahip degildir. Karar `experiment_decisions` ledger'ina
  sample snapshot ile yazilir. Tamamlanan deneyde kazanan herkese servis edilir.
- Rapor qualified oranini iki-oranli z-testi ve fark araligi ile, birden cok
  treatment'ta Bonferroni duzeltmesiyle verir; varyant basina en az 5 conversion
  yoksa karsilastirma gostermez. Revenue para birimi bazinda, testsiz ve
  "directional" etiketlidir. Her sonuc bir guven notu tasir.

## Alternatifler

- Istemcide/JS'de varyant secimi reddedildi: manipulasyon ve sizinti riski.
- Conversion'i istemciden almak reddedildi: varyant ve zaman sahteciligi.
- Otomatik kazanan (bandit/early stop) reddedildi: urun kurali AI/sistem
  ciktisinin insan onayi olmadan yayinlanmamasini ister.

## Sonuclar ve riskler

Kazanan, deney motoru uzerinden servis edilir; conversion schema'nin yeni
versiyonu olarak kalici yayini P5.3'un onayli publish akisina aittir. Widget
session 30 gun sonra silindiginde exposure session baglantisi anonimlesir; daha
gec gelen CRM revenue o session'a atfedilemez. Peeking (sonuca sik bakma) riski
sample guard ve guven notuyla azaltilir, sequential test yoktur.

## Geri alma

UI/API normal kod geri alimiyla kapatilir; calisan deneyler rollback edilir.
Uygulanmis migration degistirilmez; yeni append-only migration ile RPC
grant'leri geri cekilir. Ledger silinmez.
