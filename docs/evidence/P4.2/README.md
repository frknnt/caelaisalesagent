# P4.2 kanit ozeti

- Durum: `ACTIVE` - kod ve testler tamam; gercek API olcumu kullanici onayi ve
  anonim gercek veri bekliyor.
- Dataset: 30 sentetik + 17 adversarial (injection 5, PII 4, cross-tenant 3,
  jailbreak 5) = 47 vaka; gercek set bos (`awaiting_real_data`).
- Kural testleri: tum referans yanitlar 0 ihlal; her adversarial `bad` yanit
  kritik ihlal uretir.
- Judge: sahte judge altin etiketlerle sapma 0.8%; onyargili judge ve bos set
  reddedilir (limit 5%).
- Gate: DB `release_gate_test.sql` 19 assertion (allow/deny, tenant,
  viewer/editor, 30 gun, simulated, immutable); E2E: gate'siz automatic
  reddedilir.
- Karsilastirma raporu sablonu: `renderComparisonReport` - sahte satirlar
  "Gercek olcum onay bekliyor" ile isaretlenir.
- Denenemeyen: gercek model maliyet/gecikme olcumu (onay yok), anonim gercek
  veri.
