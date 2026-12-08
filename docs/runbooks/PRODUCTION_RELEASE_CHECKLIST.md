# P4.4 Production release checklist

Her madde change kaydında kişi, UTC zaman ve kanıt linkiyle işaretlenir.

## Go/no-go

- [ ] P4.1 gerçek 100+ pilot kararı tamam ve kabul edildi.
- [ ] P4.2 gerçek, anonim veri/model release gate'i geçti.
- [ ] P4.3 10 gerçek site saha kriterleri geçti.
- [ ] Staging/prod project ref, key, domain ve alert hedefi ayrıdır.
- [ ] Hukuki metinler ve subprocessor/retention sahipleri onaylıdır.
- [ ] `npm run check`, sıfır DB pgTAP, task E2E/smoke yeşildir.
- [ ] Tam E2E, upgrade migration ve E2E failure-proof yeşildir.
- [ ] Migration dry-run iki kişi tarafından incelendi; backup yaşı/RPO uygun.
- [ ] Son izole restore drill fingerprint, RLS, Auth ve Storage doğrulandı.
- [ ] Emergency stop ve rate-limit/load sonuçları eşik içindedir.
- [ ] SLO dashboard, status page, alert route ve on-call escalation testlidir.
- [ ] Support erişim grant/read/revoke ve audit izi doğrulandı.
- [ ] Rollback artifact/config ve roll-forward migration sahibi hazırdır.
- [ ] Changelog ve known limitations müşteri/support tarafından görülebilir.

## Deploy

1. Change freeze ve incident channel; backup restore point UTC kaydı.
2. Staging artifact checksum'u değişmeden production'a terfi eder.
3. Expand migration; app canary; health/widget/Auth/RLS smoke.
4. SLO ve error rate 15 dakika izlenir; sonra kademeli trafik.
5. Contract/backfill ayrı change'dir. Hızlı rollback koşulu önceden yazılır.

## Production kapısı kanıtı

Kapı yalnız `evaluateProductionGate` üç kanıtı birlikte doğruladığında geçer:
gerçek production deploy ID, production veri geri yükleme ID + checksum ve
başarılı gerçek incident exercise ID. Local/simulated değerler deploy/restore
yerine geçmez. Bu repository oturumunda üçü de yoktur.
