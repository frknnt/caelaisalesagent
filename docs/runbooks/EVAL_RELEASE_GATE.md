# Runbook: Eval ve release gate (P4.2)

## Sahte saglayici ile calistirma (ucretsiz, varsayilan)

`runEval({ port: new FakeLlm(...), cases: fullDataset, ... })` (bkz.
`tests/unit/eval-release-gate.test.ts`). Sonuc `simulated=true` olur ve gate
asla gecmez.

## Gercek model olcumu (kullanici onayi sart)

1. Kullanici maliyeti onaylar ve tavani belirler.
2. Ortam: `CAEL_PAID_API_TESTS="I approve paid API calls"`,
   `CAEL_EVAL_REAL_MODE=enabled`, `CAEL_EVAL_BUDGET_MICROS=<tavan>`; CI'da asla.
3. `runEval` + `calibrateJudge` (en az 10 altin etiketli ornek) +
   `evaluateReleaseGate` -> `toRecordGateArgs` ile `record_release_gate` RPC'si.
4. Rapor `passed` ise owner/admin `/app/agent` uzerinden automatic'e gecer.

## Anonim gercek veri

`importAnonymizedRecords`: kayit basina saklama dayanagi,
`ANONYMIZATION_RULES_VERSION` ile insan inceleme beyani ve kalinti PII taramasi
sart; biri eksikse tum import reddedilir.

## Rollback plani (gate raporunda zorunlu, >=40 karakter)

1. Emergency stop ac (model cagrilari durur).
2. `set_agent_operation_mode` ile `shadow` veya `off` (neden:
   `rollback`/`incident`).
3. Son kabul edilen agent surumune rollback; konusmalar insana devredilir.
4. Olay sonrasi yeni gate raporu gecmeden automatic'e donulmez.
