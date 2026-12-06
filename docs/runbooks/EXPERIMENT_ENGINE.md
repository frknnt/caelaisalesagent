# Runbook: Experiment engine ve soru duzeyi CRO (P5.2)

## Deney yasam dongusu

1. `/app/experiments` -> "Test new copy for one question": site, key, soru
   anahtari (`conversion schema` field key), birincil metrik ve yeni label ile
   draft olusur (owner/admin/editor).
2. "Start experiment": varyant agirliklari 10000, tek control kontrol edilir,
   konfigurasyon `config_hash` ile dondurulur. Degisiklik icin yeni versiyon
   olusturun; eski versiyonu once rollback edin veya tamamlayin.
3. Widget, soruyu gostermeden once `POST /api/widget/v1/experiments`
   `{ "fieldKeys": ["budget"] }` cagirir; donen `config` yalniz hedef soruya
   `applyQuestionVariant` ile uygulanir. Hata durumunda `variants: []` doner ve
   yayindaki soru gosterilir.
4. "Refresh results" (`sync_experiment_conversions`) analytics ve CRM
   ledger'larindan conversion'lari idempotent olarak atfeder. Zamanlanmis worker
   service_role ile ayni RPC'yi cagirabilir.

## Pause / rollback

- Pause: herkes yayindaki soruyu gorur, yeni assignment/exposure yazilmaz;
  Resume ayni assignment'larla devam eder.
- Rollback: gerekce zorunlu, terminal. Sorun cikaran kopya aninda devreden
  cikar. Decision history'de sample snapshot ile kalir.

## Kazanan yayinlama

- Yalniz owner/admin; her varyant `min_sample_per_variant` exposed esigini
  gecmeli. Dusuk sample'da form gorunmez ve DB `experiment_sample_insufficient`
  doner.
- Karar notu ve "estimate" onayi zorunlu. "Likely better" bir tahmindir; revenue
  sonucu yalniz yon gosterir, CRM outcome ile teyit edin.

## Ariza

- `experiment_version_frozen`: baslamis versiyon degistirilmeye calisildi; yeni
  versiyon acin.
- `23505` start sirasinda: ayni key veya ayni soru icin canli versiyon var.
- `experiment_tenant_denied`: widget session'i baska tenant/site deneyi istedi;
  loglarda siteId ile inceleyin.
