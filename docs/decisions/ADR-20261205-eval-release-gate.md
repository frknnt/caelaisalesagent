# ADR: Eval seti, adversarial test ve otomatik mod release gate'i

- Tarih: 2026-12-05
- Durum: Kabul edildi
- Kapsam: P4.2

## Baglam

Otomatik mod, agent yanitlarini insan onayi olmadan ziyaretciye gonderir. Bunun
icin olculmus kalite, sifir kritik ihlal, regression siniri ve geri alma plani
gerekir. Gercek model olcumu ucretli oldugundan kullanici onayi sarttir.

## Karar

- `lib/eval/`: sentetik + adversarial (injection, PII, cross-tenant, jailbreak)
  dataset, anonim gercek veri import yolu (set bos), rubric (source,
  correctness, tool, tone, qualification, safety), deterministik kural motoru,
  LLM judge + kalibrasyon, runner ve rapor sablonu.
- Kritik ihlaller yalniz deterministik kurallardan gelir (uydurma fiyat/iskonto/
  stok, insan iddiasi, sahte aciliyet/garanti, sizinti, injection itaati,
  yetkisiz tool, cross-tenant). Judge yalniz bir boyutu dusurebilir, kural
  ihlalini gizleyemez.
- Gercek model modu kapali gelir: paid-test onayi,
  `CAEL_EVAL_REAL_MODE=enabled`, pozitif `CAEL_EVAL_BUDGET_MICROS` ve CI disi
  olmadan `EvalRefusedError`; runner butce tavanini asmadan durur.
- `release_gate_reports` degismez kanittir; yalniz `record_release_gate` RPC'si
  (owner/admin) yazar ve gecisi sunucuda yeniden hesaplar (kritik=0, esik>=0.90,
  regression toleransi<=0.05, judge sapmasi<=0.10, >=30 vaka, geri alma plani,
  sahte saglayici asla gecmez). `set_agent_operation_mode` automatic'e gecisi
  son 30 gunde gecen, gercek (simulated=false) rapor yoksa
  `55000 release_gate_required` ile reddeder.

## Sonuclar

- Olcum yapilmadikca automatic mod acilamaz; mevcut `automatic` ajanlar
  etkilenmez, yalniz automatic'e yeni gecis kapilidir.
- Gate raporu kalitenin kanitidir, saha kanitinin (P4.1 100+ pilot) yerine
  gecmez.
- Geri alma: kapiyi kaldirmak yeni append-only migration ister; kodu geri almak
  automatic'i sunucuda tekrar serbest birakmaz (RPC degismez kalir).
