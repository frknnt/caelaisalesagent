# Paket bayrakları (canlı sohbet, hafıza, içgörü) — kanıt

Tarih: 2026-12-18. Migration:
`supabase/migrations/20261218150000_plan_feature_flags.sql`. Karar:
`docs/decisions/ADR-20261218-paket-bayraklari.md`.

| Komut                                                                                                                        | Sonuç                |
| ---------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `supabase test db .../plan_feature_flags_test.sql` (+ billing_usage, plan_pricing_addons, default_limits, widget_appearance) | 5 dosya, 181/181     |
| `npx vitest run`                                                                                                             | 105 dosya, 1170/1170 |
| `npm run typecheck`, eslint (değişen dosyalar), prettier                                                                     | geçti                |
| `npm run test:e2e -- tests/e2e/harness/plan-feature-flags.spec.ts` (derleme dahil)                                           | 6/6                  |

E2E: owner kilitli planda üç sayfada "Planı yükselt", CSV 403 (375/1440 px);
viewer kilitli planda yükseltme bağlantısı görmüyor; açık planda üç sayfa
çalışıyor ve CSV 200 (375/1440 px). Ekranlar: `locked-owner-*.png`,
`open-owner-*.png`.

Denenemeyen: tam E2E turu ve sıfır DB'de tüm pgTAP koşulmadı (kullanıcı kuralı).
Yönetim panelinde bayrak düğmesi yok; bayrak `platform_set_plan_features`
RPC'siyle değişir.
