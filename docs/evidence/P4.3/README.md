# P4.3 kanit ozeti

- Durum: `BLOCKED` - araclar ve rapor tamam; 10 gercek pilot site, 4 ucretli
  devam niyeti ve site basi kurulum suresi saha kaniti bekliyor. Gercek musteri
  veya pilot verisi yoktur; hicbir rakam uydurulmadi, seed/E2E kayitlari
  `internal_test` olarak girilir ve hicbir kriteri saglamaz.
- Bagimlilik gerekcesi: P4.1 (`BLOCKED`) ve P4.2 (`ACTIVE`) yalniz saha/onay
  bekliyor, kodlari tamam; bu yuzden P4.3 araclari yazilabildi.
- Teslim: `/app/pilot` (kohort, baseline, kurulum suresi, consent, issue
  taxonomy + owner, gorusme, lead verdict/satis geri bildirimi, haftalik
  review), `lib/pilot/report.ts` (rapor), `lib/pilot/incident-drill.ts`,
  migration `20261205170000_p4_3_pilot_program.sql`, runbook
  `docs/runbooks/PILOT_PROGRAM.md`.
- Testler: `tests/unit/pilot-program.test.ts` 8/8 (rapor rakamlari ham event
  listesiyle elle sayimla ve P3.2 raporuyla birebir,
  no_data/insufficient_sample, false/spam, dossier, kohort kriterleri,
  tatbikat); `pilot_program_test.sql` 30/30 (RLS allow+deny, tenant
  B/viewer/editor deny, consent/gorusme degismez, yazma yalniz RPC, audit,
  incident drill: critical issue + editor ile durdurma);
  privacy_data_rights_test PASS (envanter); E2E `pilot.spec.ts` (bos durum, bir
  kayit, rapor, axe, 375/1440 tasma yok). Ekranlar: `screenshots/`.
- Denenemeyen: gercek musteri, gercek pilot verisi, ucretli devam niyeti, canli
  musteriyle olay tatbikati, hosted Supabase, Safari/Firefox, fiziksel cihaz.
