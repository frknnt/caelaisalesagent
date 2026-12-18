# F04 - Eğitim formu seçili siteyi korusun (2026-12-18)

- Kapsam: metin, soru-cevap, bağlantı, hata, dosya yükleme ve başka tenant
  reddi.
- Kök neden (503): 12-16 koşusundaki yerel Storage 503'ü uygulama hatası
  değildi; o koşuda kullanılan Storage konteyneri sağlıksızdı. Yeni geçici
  Supabase yığınında (`scripts/run-e2e.mjs`) Storage 200 döndü, kod ve migration
  değişikliği gerekmedi.
- Komut:
  `node scripts/run-e2e.mjs --project=harness tests/e2e/harness/knowledge-site-return.spec.ts`
  -> 4/4 geçti (oturum + metin/SSS/bağlantı + dosya + başka tenant). Dosya testi
  "eğitim kuyruğuna alındı" durumunu, aynı site/sekmeyi ve kaynak satırını
  doğruluyor.
- `eslint` (spec ve `return-url.ts`), `tsc --noEmit` ve `knowledge-return-url`
  Vitest (4/4) geçti.
