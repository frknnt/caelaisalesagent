# Flow canvas ve template marketplace runbook'u

Karar:
[`ADR-20261207-flow-canvas-template-marketplace.md`](../decisions/ADR-20261207-flow-canvas-template-marketplace.md).

## Draft, simulator ve yayin

1. `/app/flows` icinde site ve formu secin. Canvas mevcut conversion schema'nin
   gorsel gorunumudur; ayri bir runtime semasi degildir.
2. Validation listesindeki cycle, dead end, unreachable field, broken connector,
   eksik result template veya route sorunlarini giderin. Sorun varken save ve
   publish yapmayin.
3. Simulatoru ornek cevaplarla calistirin. Tool/result/route satirlari yalniz
   `dry run` olmalidir; connector job'i, lead, event, ucret veya dis istek
   uretmemelidir.
4. `Save draft` yeni immutable schema version'i ve canvas overlay'i olusturur.
   Diff'i inceleyin, sonra draft'i publish edin. Connector save'den sonra
   disable/expire olduysa publish DB tarafinda fail-closed reddedilir.

## Template yayin ve review

- Private template owner/admin/editor tarafindan kullanilabilir; blocking scan
  bulgusu varsa version yine engellenir.
- Public template yalniz owner/admin tarafindan gonderilir. `pending` durumda
  listelenmez veya clone edilemez.
- Reviewer yazar organizasyonuna uye olmamalidir. Definition, finish action,
  attribution ve scan bulgularini inceleyip notla approve/reject eder. Approval
  aninda integrity hash ve guvenlik taramasi tekrar calisir.
- Secret, script, hidden control, insecure URL, unsafe regex, PII veya tenant
  URL bulgusunda public yayin fail-closed kalir. Finding ekranina secret metnini
  kopyalamayin.

## Clone ve update

- Clone hedef tenant/site icinde yeni draft olusturur; source connector, result,
  rubric binding'i veya tenant ID'si kopyalanmaz.
- Yeni onayli public version `Update available` olarak gorunur. Apply islemi
  mevcut clone'a yeni draft yazar; canli published version degismez.
- Update diff'i ve simulatoru yeniden inceleyip insan olarak publish edin.

## Sorun ve geri alma

- `flow_broken_connector`: connector config, site kapsami, enabled durumu ve
  token expiry'yi mevcut `CONNECTOR_DELIVERY.md` runbook'uyla duzeltin.
- `flow_template_scan_failed` / `blocked`: bulguyu kaynak schema'da giderip yeni
  version gonderin; review veya scan'i atlamayin.
- `flow_template_integrity`: version'i kullanmayin, marketplace'i durdurun ve
  audit olaylarini inceleyin.
- Form sorunu: version history'den onceki archived version'a rollback edin.
  Template/event ledger'ini silmeyin.
